import { NextResponse } from "next/server";
import { turso } from "@/lib/turso";
import { getCurrentUser } from "@/lib/auth";
import { extractBirthYear } from "@/lib/mappers";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để chỉnh sửa." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: "ID không hợp lệ." }, { status: 400 });
  }

  try {
    const body = (await req.json()) as {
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
    };

    const fullName = body.full_name?.trim();
    if (!fullName) {
      return NextResponse.json(
        { error: "Vui lòng nhập họ tên." },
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

    const gender: "M" | "F" = body.gender === "F" ? "F" : "M";
    const generation = Math.max(1, Number(body.generation || 1));
    const birthOrder = Math.max(1, Number(body.birth_order || 1));
    const birthDate = body.birth_date?.trim() || null;
    const birthYear = extractBirthYear(birthDate, body.birth_year ?? null);
    const deathLunar = body.death_lunar?.trim() || null;
    const fatherId = body.father_id ? Number(body.father_id) : null;
    const motherId = body.mother_id ? Number(body.mother_id) : null;
    const note = body.note?.trim() || null;

    await turso.execute({
      sql: `UPDATE people
            SET full_name = ?,
                gender = ?,
                generation = ?,
                birth_order = ?,
                birth_year = ?,
                birth_date = ?,
                death_lunar = ?,
                avatar = ?,
                father_id = ?,
                mother_id = ?,
                note = ?
            WHERE id = ? AND deleted_at IS NULL`,
      args: [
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
        personId,
      ],
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("PATCH /api/people/[id] error:", err);
    return NextResponse.json(
      { error: "Không thể cập nhật thông tin." },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để xóa thành viên." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: "ID không hợp lệ." }, { status: 400 });
  }

  try {
    // Gỡ liên kết khóa ngoại ở con cái và bảng hôn nhân trước khi xóa vĩnh viễn
    await turso.batch(
      [
        {
          sql: "UPDATE people SET father_id = NULL WHERE father_id = ?",
          args: [personId],
        },
        {
          sql: "UPDATE people SET mother_id = NULL WHERE mother_id = ?",
          args: [personId],
        },
        {
          sql: "DELETE FROM marriages WHERE husband_id = ? OR wife_id = ?",
          args: [personId, personId],
        },
        {
          sql: "DELETE FROM people WHERE id = ?",
          args: [personId],
        },
      ],
      "write"
    );

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("DELETE /api/people/[id] error:", err);
    return NextResponse.json(
      { error: "Không thể xóa thành viên khỏi cơ sở dữ liệu." },
      { status: 500 }
    );
  }
}
