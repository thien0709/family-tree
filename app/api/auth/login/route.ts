import { NextResponse } from "next/server";
import { turso } from "@/lib/turso";
import { setSessionCookie, verifyPassword } from "@/lib/auth";

export async function POST(req: Request) {
  try {
    const body = (await req.json()) as {
      username?: string;
      password?: string;
    };

    const username = body.username?.trim();
    const password = body.password ?? "";

    if (!username || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ tên đăng nhập và mật khẩu." },
        { status: 400 }
      );
    }

    const res = await turso.execute({
      sql: "SELECT id, username, password_hash, full_name, role FROM users WHERE username = ? LIMIT 1",
      args: [username],
    });

    if (res.rows.length === 0) {
      return NextResponse.json(
        { error: "Tên đăng nhập hoặc mật khẩu không đúng." },
        { status: 401 }
      );
    }

    const row = res.rows[0];
    const ok = verifyPassword(password, String(row.password_hash ?? ""));
    if (!ok) {
      return NextResponse.json(
        { error: "Tên đăng nhập hoặc mật khẩu không đúng." },
        { status: 401 }
      );
    }

    const user = {
      id: Number(row.id),
      username: String(row.username),
      full_name: String(row.full_name ?? row.username),
      role: String(row.role ?? "admin"),
    };

    await setSessionCookie(user);
    return NextResponse.json({ user });
  } catch (err) {
    console.error("Login error:", err);
    return NextResponse.json(
      { error: "Không thể đăng nhập lúc này. Hãy kiểm tra bảng users trong Turso." },
      { status: 500 }
    );
  }
}
