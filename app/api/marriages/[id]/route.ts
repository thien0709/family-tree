import { NextResponse } from "next/server";
import { turso } from "@/lib/turso";
import { getCurrentUser } from "@/lib/auth";

export async function PATCH(
  req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để cập nhật tình trạng hôn nhân." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const marriageId = Number(id);
  if (!Number.isInteger(marriageId) || marriageId <= 0) {
    return NextResponse.json({ error: "ID hôn nhân không hợp lệ." }, { status: 400 });
  }

  try {
    const body = (await req.json()) as {
      status?: "married" | "divorced";
    };
    const status = body.status === "divorced" ? "divorced" : "married";

    await turso.execute({
      sql: "UPDATE marriages SET status = ? WHERE id = ?",
      args: [status, marriageId],
    });

    return NextResponse.json({ ok: true, status });
  } catch (err) {
    console.error("PATCH /api/marriages/[id] error:", err);
    return NextResponse.json(
      {
        error:
          "Không thể cập nhật trạng thái hôn nhân. Hãy chắc chắn đã thêm cột status vào bảng marriages.",
      },
      { status: 500 }
    );
  }
}
