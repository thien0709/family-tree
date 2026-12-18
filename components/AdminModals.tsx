"use client";

import { useState, useRef } from "react";
import type { Person } from "@/lib/turso";
import type { SessionUser } from "@/lib/auth";

export type PersonFormMode =
  | { type: "create" }
  | { type: "edit"; person: Person }
  | {
      type: "add-child";
      parent: Person;
      otherParent: Person | null;
      nextBirthOrder?: number;
    }
  | { type: "add-spouse"; partner: Person }
  | { type: "add-parent"; child: Person };

/** Nén và cắt vuông ảnh upload về tối đa 256x256 để lưu gọn trong Turso */
async function compressImageToDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Không đọc được file ảnh."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("File không phải ảnh hợp lệ."));
      img.onload = () => {
        const size = 256;
        const canvas = document.createElement("canvas");
        canvas.width = size;
        canvas.height = size;
        const ctx = canvas.getContext("2d");
        if (!ctx) {
          reject(new Error("Trình duyệt không hỗ trợ xử lý ảnh."));
          return;
        }
        const minDim = Math.min(img.width, img.height);
        const sx = (img.width - minDim) / 2;
        const sy = (img.height - minDim) / 2;
        ctx.drawImage(img, sx, sy, minDim, minDim, 0, 0, size, size);

        let dataUrl = canvas.toDataURL("image/webp", 0.82);
        if (!dataUrl.startsWith("data:image/webp")) {
          dataUrl = canvas.toDataURL("image/jpeg", 0.82);
        }
        resolve(dataUrl);
      };
      img.src = String(reader.result);
    };
    reader.readAsDataURL(file);
  });
}

const inputCls =
  "mt-1 w-full rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg0)] px-3 py-2 text-sm text-[var(--gb-fg)] placeholder:text-[var(--gb-fg-muted)] outline-none transition-colors focus:border-[var(--gb-yellow)]";

export function LoginModal({
  onClose,
  onSuccess,
}: {
  onClose: () => void;
  onSuccess: (user: SessionUser) => void;
}) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const res = await fetch("/api/auth/login", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username, password }),
      });
      const data = (await res.json()) as { user?: SessionUser; error?: string };
      if (!res.ok || !data.user) {
        setError(data.error || "Đăng nhập thất bại.");
        return;
      }
      onSuccess(data.user);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-content-in w-full max-w-sm rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] p-6 text-[var(--gb-fg)] shadow-2xl select-text"
      >
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold">Đăng nhập quản trị</h2>
            <p className="mt-0.5 text-xs text-[var(--gb-fg-muted)]">
              Dành cho quản trị viên chỉnh sửa gia phả
            </p>
          </div>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--gb-fg-muted)] hover:bg-[var(--gb-bg1)] hover:text-[var(--gb-fg)]"
          >
            ✕
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-5 space-y-3.5">
          <div>
            <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
              Tên đăng nhập
            </label>
            <input
              type="text"
              required
              autoFocus
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="admin"
              className={inputCls}
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
              Mật khẩu
            </label>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className={inputCls}
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[var(--gb-red)]/30 bg-[var(--gb-red-soft)] px-3 py-2 text-xs text-[var(--gb-red)]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full rounded-xl bg-[var(--gb-red)] py-2.5 text-sm font-semibold text-[#fbf1c7] shadow-sm transition-colors hover:bg-[var(--gb-red-hover)] disabled:opacity-60"
          >
            {loading ? "Đang xác thực..." : "Đăng nhập"}
          </button>
        </form>
      </div>
    </div>
  );
}

export function PersonFormModal({
  mode,
  people,
  onClose,
  onSaved,
}: {
  mode: PersonFormMode;
  people: Person[];
  onClose: () => void;
  onSaved: (savedPersonId?: number) => void;
}) {
  const initial = (() => {
    if (mode.type === "edit") {
      return {
        full_name: mode.person.full_name,
        gender: mode.person.gender,
        generation: mode.person.generation,
        birth_order: mode.person.birth_order,
        birth_date: mode.person.birth_date ?? mode.person.birth_year ?? "",
        death_lunar: mode.person.death_lunar ?? "",
        avatar: mode.person.avatar ?? "",
        father_id: mode.person.father_id ? String(mode.person.father_id) : "",
        mother_id: mode.person.mother_id ? String(mode.person.mother_id) : "",
        note: mode.person.note ?? "",
      };
    }
    if (mode.type === "add-child") {
      const father =
        mode.parent.gender === "M"
          ? mode.parent
          : mode.otherParent?.gender === "M"
            ? mode.otherParent
            : null;
      const mother =
        mode.parent.gender === "F"
          ? mode.parent
          : mode.otherParent?.gender === "F"
            ? mode.otherParent
            : null;
      return {
        full_name: "",
        gender: "M" as "M" | "F",
        generation: mode.parent.generation + 1,
        birth_order: mode.nextBirthOrder ?? 1,
        birth_date: "",
        death_lunar: "",
        avatar: "",
        father_id: father ? String(father.id) : "",
        mother_id: mother ? String(mother.id) : "",
        note: "",
      };
    }
    if (mode.type === "add-spouse") {
      return {
        full_name: "",
        gender: (mode.partner.gender === "M" ? "F" : "M") as "M" | "F",
        generation: mode.partner.generation,
        birth_order: 1,
        birth_date: "",
        death_lunar: "",
        avatar: "",
        father_id: "",
        mother_id: "",
        note: "",
      };
    }
    if (mode.type === "add-parent") {
      const missingFather = !mode.child.father_id;
      return {
        full_name: "",
        gender: (missingFather ? "M" : "F") as "M" | "F",
        generation: mode.child.generation - 1,
        birth_order: 1,
        birth_date: "",
        death_lunar: "",
        avatar: "",
        father_id: "",
        mother_id: "",
        note: "",
      };
    }
    return {
      full_name: "",
      gender: "M" as "M" | "F",
      generation: 1,
      birth_order: 1,
      birth_date: "",
      death_lunar: "",
      avatar: "",
      father_id: "",
      mother_id: "",
      note: "",
    };
  })();

  const [fullName, setFullName] = useState(initial.full_name);
  const [gender, setGender] = useState<"M" | "F">(initial.gender);
  const [generation, setGeneration] = useState(initial.generation);
  const [birthOrder, setBirthOrder] = useState(initial.birth_order);
  const [birthDate, setBirthDate] = useState(initial.birth_date);
  const [isDeceased, setIsDeceased] = useState(Boolean(initial.death_lunar));
  const [deathLunar, setDeathLunar] = useState(
    initial.death_lunar === "Chưa rõ" ? "" : initial.death_lunar
  );
  const [avatar, setAvatar] = useState(initial.avatar);
  const [avatarTab, setAvatarTab] = useState<"upload" | "url">(
    initial.avatar.startsWith("data:") ? "upload" : "url"
  );
  const [fatherId, setFatherId] = useState(initial.father_id);
  const [motherId, setMotherId] = useState(initial.mother_id);
  const [note, setNote] = useState(initial.note);
  const [marriageStatus, setMarriageStatus] = useState<"married" | "divorced">(
    "married"
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const title =
    mode.type === "edit"
      ? `Chỉnh sửa: ${mode.person.full_name}`
      : mode.type === "add-child"
        ? mode.otherParent
          ? `Thêm con của ${mode.parent.full_name} & ${mode.otherParent.full_name}`
          : `Thêm con cho ${mode.parent.full_name}`
        : mode.type === "add-spouse"
          ? `Thêm ${mode.partner.gender === "M" ? "vợ" : "chồng"} cho ${mode.partner.full_name}`
          : mode.type === "add-parent"
            ? `Thêm bố/mẹ cho ${mode.child.full_name}`
            : "Thêm thành viên mới";

  const isContextualAdd =
    mode.type === "add-child" ||
    mode.type === "add-spouse" ||
    mode.type === "add-parent";

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!file.type.startsWith("image/")) {
      setError("Vui lòng chọn file ảnh (JPG, PNG, WebP...).");
      return;
    }
    setError(null);
    setUploading(true);
    try {
      const dataUrl = await compressImageToDataUrl(file);
      setAvatar(dataUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Lỗi xử lý ảnh.");
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = "";
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload = {
        full_name: fullName.trim(),
        gender,
        generation: Number(generation),
        birth_order: Number(birthOrder),
        birth_date: birthDate.trim() || null,
        death_lunar: isDeceased ? deathLunar.trim() || "Chưa rõ" : null,
        avatar: avatar.trim() || null,
        father_id: fatherId ? Number(fatherId) : null,
        mother_id: motherId ? Number(motherId) : null,
        note: note.trim() || null,
        spouse_of_id: mode.type === "add-spouse" ? mode.partner.id : null,
        marriage_status:
          mode.type === "add-spouse" ? marriageStatus : undefined,
        parent_of_id: mode.type === "add-parent" ? mode.child.id : null,
      };

      const url =
        mode.type === "edit"
          ? `/api/people/${mode.person.id}`
          : "/api/people";
      const method = mode.type === "edit" ? "PATCH" : "POST";

      const res = await fetch(url, {
        method,
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { id?: number; error?: string };
      if (!res.ok) {
        setError(data.error || "Không thể lưu thông tin.");
        return;
      }

      onSaved(mode.type === "edit" ? mode.person.id : data.id);
    } catch {
      setError("Lỗi kết nối máy chủ.");
    } finally {
      setSaving(false);
    }
  };

  const maleCandidates = people.filter(
    (p) => p.gender === "M" && (mode.type !== "edit" || p.id !== mode.person.id)
  );
  const femaleCandidates = people.filter(
    (p) => p.gender === "F" && (mode.type !== "edit" || p.id !== mode.person.id)
  );

  return (
    <div
      onClick={onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="animate-content-in flex max-h-[90vh] w-full max-w-lg flex-col overflow-hidden rounded-2xl border border-[var(--gb-border)] bg-[var(--gb-surface)] text-[var(--gb-fg)] shadow-2xl select-text"
      >
        <div className="flex items-center justify-between border-b border-[var(--gb-border)] px-5 py-4">
          <h2 className="text-base font-bold">{title}</h2>
          <button
            onClick={onClose}
            className="rounded-lg p-1.5 text-[var(--gb-fg-muted)] hover:bg-[var(--gb-bg1)] hover:text-[var(--gb-fg)]"
          >
            ✕
          </button>
        </div>

        <form
          onSubmit={handleSubmit}
          className="flex-1 space-y-4 overflow-y-auto p-5 text-sm"
        >
          {/* Chọn Avatar: Upload hoặc Dán link */}
          <div className="rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] p-3.5">
            <div className="flex items-center gap-3.5">
              <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-[var(--gb-surface)] bg-[var(--gb-bg2)] shadow-sm">
                {avatar ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img
                    src={avatar}
                    alt="Xem trước avatar"
                    className="h-full w-full object-cover"
                  />
                ) : (
                  <span className="text-xs text-[var(--gb-fg-muted)]">
                    Chưa có
                  </span>
                )}
              </div>

              <div className="min-w-0 flex-1">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setAvatarTab("upload")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      avatarTab === "upload"
                        ? "bg-[var(--gb-fg)] text-[var(--gb-bg0)]"
                        : "bg-[var(--gb-surface)] text-[var(--gb-fg-muted)] hover:text-[var(--gb-fg)]"
                    }`}
                  >
                    Tải ảnh lên
                  </button>
                  <button
                    type="button"
                    onClick={() => setAvatarTab("url")}
                    className={`rounded-lg px-2.5 py-1 text-xs font-medium transition-colors ${
                      avatarTab === "url"
                        ? "bg-[var(--gb-fg)] text-[var(--gb-bg0)]"
                        : "bg-[var(--gb-surface)] text-[var(--gb-fg-muted)] hover:text-[var(--gb-fg)]"
                    }`}
                  >
                    Dán link ảnh
                  </button>
                  {avatar && (
                    <button
                      type="button"
                      onClick={() => setAvatar("")}
                      className="ml-auto text-xs text-[var(--gb-red)] hover:underline"
                    >
                      Xóa ảnh
                    </button>
                  )}
                </div>

                {avatarTab === "upload" ? (
                  <div className="mt-2">
                    <input
                      ref={fileInputRef}
                      type="file"
                      accept="image/*"
                      onChange={handleFileChange}
                      className="hidden"
                    />
                    <button
                      type="button"
                      disabled={uploading}
                      onClick={() => fileInputRef.current?.click()}
                      className="w-full rounded-lg border border-dashed border-[var(--gb-border)] bg-[var(--gb-bg0)] px-3 py-2 text-xs font-medium text-[var(--gb-fg2)] transition-colors hover:border-[var(--gb-yellow)]"
                    >
                      {uploading
                        ? "Đang nén ảnh..."
                        : "Chọn ảnh từ máy (tự động nén gọn)"}
                    </button>
                  </div>
                ) : (
                  <input
                    type="text"
                    value={avatar.startsWith("data:") ? "" : avatar}
                    onChange={(e) => setAvatar(e.target.value)}
                    placeholder="https://example.com/avatar.jpg"
                    className="mt-2 w-full rounded-lg border border-[var(--gb-border)] bg-[var(--gb-bg0)] px-2.5 py-1.5 text-xs text-[var(--gb-fg)] placeholder:text-[var(--gb-fg-muted)] outline-none focus:border-[var(--gb-yellow)]"
                  />
                )}
              </div>
            </div>
          </div>

          {/* Họ tên & Giới tính */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="sm:col-span-2">
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Họ và tên *
              </label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="Nguyễn Văn A"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Giới tính
              </label>
              <select
                value={gender}
                onChange={(e) => setGender(e.target.value as "M" | "F")}
                className={inputCls}
              >
                <option value="M">Nam</option>
                <option value="F">Nữ</option>
              </select>
            </div>
          </div>

          {/* Đời thứ, Thứ tự sinh, Ngày sinh, Tình trạng */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Đời thứ
              </label>
              <input
                type="number"
                min={1}
                value={generation}
                onChange={(e) => setGeneration(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Thứ tự con (1 = trưởng)
              </label>
              <input
                type="number"
                min={1}
                value={birthOrder}
                onChange={(e) => setBirthOrder(Number(e.target.value))}
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Ngày tháng năm sinh
              </label>
              <input
                type="text"
                value={birthDate}
                onChange={(e) => setBirthDate(e.target.value)}
                placeholder="15/03/1986"
                className={inputCls}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Tình trạng
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] p-1">
                <button
                  type="button"
                  onClick={() => setIsDeceased(false)}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                    !isDeceased
                      ? "bg-[var(--gb-green)] text-[var(--gb-bg0)] shadow-xs"
                      : "text-[var(--gb-fg-muted)] hover:bg-[var(--gb-surface)]"
                  }`}
                >
                  Còn sống
                </button>
                <button
                  type="button"
                  onClick={() => setIsDeceased(true)}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                    isDeceased
                      ? "bg-[var(--gb-fg-muted)] text-[var(--gb-bg0)] shadow-xs"
                      : "text-[var(--gb-fg-muted)] hover:bg-[var(--gb-surface)]"
                  }`}
                >
                  Đã mất
                </button>
              </div>
            </div>
          </div>

          {isDeceased && (
            <div className="animate-content-in rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] p-3">
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Ngày giỗ (Âm lịch)
              </label>
              <input
                type="text"
                value={deathLunar}
                onChange={(e) => setDeathLunar(e.target.value)}
                placeholder="Ví dụ: 15/08 Âm lịch (để trống nếu chưa rõ)"
                className={inputCls}
              />
            </div>
          )}

          {mode.type === "add-spouse" && (
            <div>
              <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                Tình trạng hôn nhân
              </label>
              <div className="mt-1 grid grid-cols-2 gap-1 rounded-xl border border-[var(--gb-border)] bg-[var(--gb-bg1)] p-1">
                <button
                  type="button"
                  onClick={() => setMarriageStatus("married")}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                    marriageStatus === "married"
                      ? "bg-[var(--gb-yellow-line)] text-[#282828] shadow-xs"
                      : "text-[var(--gb-fg-muted)] hover:bg-[var(--gb-surface)]"
                  }`}
                >
                  Đang là vợ chồng
                </button>
                <button
                  type="button"
                  onClick={() => setMarriageStatus("divorced")}
                  className={`rounded-lg py-1.5 text-xs font-semibold transition-all ${
                    marriageStatus === "divorced"
                      ? "bg-[var(--gb-fg-muted)] text-[var(--gb-bg0)] shadow-xs"
                      : "text-[var(--gb-fg-muted)] hover:bg-[var(--gb-surface)]"
                  }`}
                >
                  Đã ly hôn
                </button>
              </div>
              {marriageStatus === "married" && (
                <p className="mt-1.5 text-[11px] text-[var(--gb-fg-muted)]">
                  Nếu đã có hôn nhân trước (và người đó còn sống), hệ thống sẽ tự
                  động chuyển hôn nhân cũ sang trạng thái <strong>Đã ly hôn</strong>.
                </p>
              )}
            </div>
          )}

          {!isContextualAdd && (
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                  Bố
                </label>
                <select
                  value={fatherId}
                  onChange={(e) => setFatherId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">-- Không chọn --</option>
                  {maleCandidates.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} (Đời {p.generation})
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
                  Mẹ
                </label>
                <select
                  value={motherId}
                  onChange={(e) => setMotherId(e.target.value)}
                  className={inputCls}
                >
                  <option value="">-- Không chọn --</option>
                  {femaleCandidates.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.full_name} (Đời {p.generation})
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[var(--gb-fg-muted)]">
              Ghi chú / Tiểu sử
            </label>
            <textarea
              rows={2}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Thông tin thêm về thành viên..."
              className={inputCls}
            />
          </div>

          {error && (
            <div className="rounded-xl border border-[var(--gb-red)]/30 bg-[var(--gb-red-soft)] px-3 py-2 text-xs text-[var(--gb-red)]">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-xl border border-[var(--gb-border)] px-4 py-2 text-xs font-medium text-[var(--gb-fg-muted)] hover:bg-[var(--gb-bg1)]"
            >
              Hủy
            </button>
            <button
              type="submit"
              disabled={saving || uploading}
              className="rounded-xl bg-[var(--gb-red)] px-5 py-2 text-xs font-semibold text-[#fbf1c7] shadow-sm transition-colors hover:bg-[var(--gb-red-hover)] disabled:opacity-60"
            >
              {saving ? "Đang lưu..." : "Lưu thông tin"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
