import { NextResponse } from "next/server";
import { turso } from "@/lib/turso";
import { getCurrentUser } from "@/lib/auth";

export async function POST(
  _req: Request,
  context: { params: Promise<{ id: string }> }
) {
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json(
      { error: "Bạn cần đăng nhập để khôi phục thành viên." },
      { status: 401 }
    );
  }

  const { id } = await context.params;
  const personId = Number(id);
  if (!Number.isInteger(personId) || personId <= 0) {
    return NextResponse.json({ error: "ID không hợp lệ." }, { status: 400 });
  }

  try {
    await turso.execute({
      sql: "UPDATE people SET deleted_at = NULL WHERE id = ?",
      args: [personId],
    });

    return NextResponse.json({ ok: true });
  } catch (err) {
    console.error("POST /api/people/[id]/restore error:", err);
    return NextResponse.json(
      { error: "Không thể khôi phục thành viên." },
      { status: 500 }
    );
  }
}
