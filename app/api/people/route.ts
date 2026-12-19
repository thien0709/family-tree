import { NextResponse } from "next/server";
import { turso } from "@/lib/turso";
import { getCurrentUser } from "@/lib/auth";
import { extractBirthYear, mapMarriage, mapPerson } from "@/lib/mappers";

export async function GET(req: Request) {
  try {
    const { searchParams } = new URL(req.url);
    const treeId = Math.max(1, Number(searchParams.get("tree_id") || 1));

    const [activeRes, marriagesRes] = await Promise.all([
      turso.execute({
        sql: "SELECT * FROM people WHERE tree_id = ? AND deleted_at IS NULL ORDER BY generation, birth_order, id",
        args: [treeId],
      }),
      turso.execute({
        sql: "SELECT * FROM marriages WHERE tree_id = ? ORDER BY marriage_order, id",
        args: [treeId],
      }),
    ]);

    return NextResponse.json({
      people: activeRes.rows.map((r) => mapPerson(r as Record<string, unknown>)),
      marriages: marriagesRes.rows.map((r) => mapMarriage(r as Record<string, unknown>)),
    });
  } catch (err) {
    console.error("GET /api/people error:", err);
    return NextResponse.json(
      { error: "Không tải được dữ liệu gia phả." },
      { status: 500 }
    );
  }
}

export async function POST(req: Request) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để thêm thành viên." },
      { status: 401 }
    );
  }

  try {
    const body = (await req.json()) as {
      tree_id?: number;
      full_name?: string;
      gender?: "M" | "F";
      generation?: number;
      birth_order?: number;
      birth_year?: string | null;
      birth_date?: string | null;
      death_lunar?: string | null;
      avatar?: string | null;
      father_id?: number | null;
      mother_id?: number | null;
      note?: string | null;
      spouse_of_id?: number | null;
      marriage_status?: "married" | "divorced";
      parent_of_id?: number | null;
    };

    const fullName = body.full_name?.trim();
    if (!fullName) {
      return NextResponse.json(
        { error: "Vui lòng nhập họ tên thành viên." },
        { status: 400 }
      );
    }

    const avatar = body.avatar?.trim() || null;
    if (avatar && avatar.length > 500_000) {
      return NextResponse.json(
        { error: "Ảnh đại diện quá lớn, vui lòng chọn ảnh nhỏ hơn." },
        { status: 400 }
      );
    }

    const treeId = Math.max(1, Number(body.tree_id || 1));
    const gender: "M" | "F" = body.gender === "F" ? "F" : "M";
    let generation = Math.max(1, Number(body.generation || 1));

    // Nếu thêm bố/mẹ cho người đang ở Đời 1 => chỉ đẩy đời của đúng gia phả (tree_id) này lên +1
    if (body.parent_of_id && Number(body.generation) <= 0) {
      await turso.execute({
        sql: "UPDATE people SET generation = generation + 1 WHERE tree_id = ?",
        args: [treeId],
      });
      generation = 1;
    }

    const birthOrder = Math.max(1, Number(body.birth_order || 1));
    const birthDate = body.birth_date?.trim() || null;
    const birthYear = extractBirthYear(birthDate, body.birth_year ?? null);
    const deathLunar = body.death_lunar?.trim() || null;
    const fatherId = body.father_id ? Number(body.father_id) : null;
    const motherId = body.mother_id ? Number(body.mother_id) : null;
    const note = body.note?.trim() || null;

    const insertRes = await turso.execute({
      sql: `INSERT INTO people (
              tree_id, full_name, gender, generation, birth_order,
              birth_year, birth_date, death_lunar, avatar,
              father_id, mother_id, note
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      args: [
        treeId,
        fullName,
        gender,
        generation,
        birthOrder,
        birthYear,
        birthDate,
        deathLunar,
        avatar,
        fatherId,
        motherId,
        note,
      ],
    });

    const newId = Number(insertRes.lastInsertRowid);

    // Nếu thêm vợ/chồng cho một người đã có => tự động tạo bản ghi hôn nhân
    if (body.spouse_of_id && newId) {
      const targetSpouseRes = await turso.execute({
        sql: "SELECT id, gender FROM people WHERE id = ? LIMIT 1",
        args: [Number(body.spouse_of_id)],
      });
      if (targetSpouseRes.rows.length > 0) {
        const partner = targetSpouseRes.rows[0];
        const partnerId = Number(partner.id);
        const partnerGender = partner.gender === "F" ? "F" : "M";
        const husbandId =
          gender === "M" && partnerGender === "F" ? newId : partnerId;
        const wifeId = husbandId === newId ? partnerId : newId;

        const orderRes = await turso.execute({
          sql: "SELECT COALESCE(MAX(marriage_order), 0) AS max_order FROM marriages WHERE husband_id = ? OR wife_id = ?",
          args: [partnerId, partnerId],
        });
        const nextOrder = Number(orderRes.rows[0]?.max_order ?? 0) + 1;
        const mStatus =
          body.marriage_status === "divorced" ? "divorced" : "married";

        // Nếu kết hôn mới (đang là vợ chồng), tự động chuyển hôn nhân cũ của người kia thành 'divorced' (trừ khi vợ/chồng cũ đã mất)
        if (mStatus === "married") {
          try {
            await turso.execute({
              sql: `UPDATE marriages
                    SET status = 'divorced'
                    WHERE (husband_id = ? OR wife_id = ?)
                      AND (status IS NULL OR status = 'married')
                      AND EXISTS (
                        SELECT 1 FROM people p
                        WHERE p.id = CASE
                          WHEN marriages.husband_id = ? THEN marriages.wife_id
                          ELSE marriages.husband_id
                        END
                        AND p.death_lunar IS NULL
                      )`,
              args: [partnerId, partnerId, partnerId],
            });
          } catch {
            // Bỏ qua nếu bảng marriages chưa có cột status
          }
        }

        try {
          await turso.execute({
            sql: "INSERT INTO marriages (tree_id, husband_id, wife_id, marriage_order, status) VALUES (?, ?, ?, ?, ?)",
            args: [treeId, husbandId, wifeId, nextOrder, mStatus],
          });
        } catch {
          await turso.execute({
            sql: "INSERT INTO marriages (tree_id, husband_id, wife_id, marriage_order) VALUES (?, ?, ?, ?)",
            args: [treeId, husbandId, wifeId, nextOrder],
          });
        }
      }
    }

    // Nếu thêm bố/mẹ cho một người đã có => tự động gắn father_id / mother_id và nối hôn nhân nếu đã có người kia
    if (body.parent_of_id && newId) {
      const childRes = await turso.execute({
        sql: "SELECT id, father_id, mother_id FROM people WHERE id = ? LIMIT 1",
        args: [Number(body.parent_of_id)],
      });
      if (childRes.rows.length > 0) {
        const child = childRes.rows[0];
        const childId = Number(child.id);
        const existingFatherId =
          child.father_id !== null ? Number(child.father_id) : null;
        const existingMotherId =
          child.mother_id !== null ? Number(child.mother_id) : null;

        if (gender === "M") {
          await turso.execute({
            sql: "UPDATE people SET father_id = ? WHERE id = ?",
            args: [newId, childId],
          });
          if (existingMotherId) {
            await turso.execute({
              sql: "INSERT INTO marriages (tree_id, husband_id, wife_id, marriage_order, status) VALUES (?, ?, ?, 1, 'married')",
              args: [treeId, newId, existingMotherId],
            });
          }
        } else {
          await turso.execute({
            sql: "UPDATE people SET mother_id = ? WHERE id = ?",
            args: [newId, childId],
          });
          if (existingFatherId) {
            await turso.execute({
              sql: "INSERT INTO marriages (tree_id, husband_id, wife_id, marriage_order, status) VALUES (?, ?, ?, 1, 'married')",
              args: [treeId, existingFatherId, newId],
            });
          }
        }
      }
    }

    return NextResponse.json({ id: newId }, { status: 201 });
  } catch (err) {
    console.error("POST /api/people error:", err);
    return NextResponse.json(
      { error: "Không thể thêm thành viên mới." },
      { status: 500 }
    );
  }
}
