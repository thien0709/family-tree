import type { Person, Marriage } from "@/lib/turso";
import { computeTreeLayout, RADIUS } from "@/lib/tree-layout";

function getTodayStamp(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

function triggerDownload(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

function escapeCsvCell(value: string): string {
  const str = value.replace(/\r?\n/g, " ");
  if (/[",]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

export type ExportThemeMode = "light" | "dark";

interface ExportPalette {
  mode: ExportThemeMode;
  pageBg: string;
  printBg: string;
  surface: string;
  surfaceAlt: string;
  surfaceSubtle: string;
  border: string;
  borderSoft: string;
  borderStrong: string;
  text: string;
  textStrong: string;
  textBody: string;
  textMuted: string;
  textSubtle: string;
  btnBg: string;
  btnHover: string;
  btnText: string;
  groupAccent: string;
  badgeBg: string;
  badgeBorder: string;
  badgeText: string;
  badgeHover: string;
  badgeInLawBg: string;
  badgeInLawText: string;
  maleColor: string;
  maleFill: string;
  femaleColor: string;
  femaleFill: string;
  aliveBg: string;
  aliveText: string;
  aliveDot: string;
  deadBg: string;
  deadText: string;
  deadDot: string;
  branchStroke: string;
  marriageStroke: string;
  marriageCenterFill: string;
  divorceStroke: string;
  divorceSlash: string;
  avatarStatusBorder: string;
}

const LIGHT_EXPORT_PALETTE: ExportPalette = {
  mode: "light",
  pageBg: "#f4f4f5",
  printBg: "#ffffff",
  surface: "#ffffff",
  surfaceAlt: "#f8fafc",
  surfaceSubtle: "#fafafa",
  border: "#e4e4e7",
  borderSoft: "#f1f5f9",
  borderStrong: "#18181b",
  text: "#18181b",
  textStrong: "#0f172a",
  textBody: "#334155",
  textMuted: "#64748b",
  textSubtle: "#71717a",
  btnBg: "#18181b",
  btnHover: "#27272a",
  btnText: "#ffffff",
  groupAccent: "#475569",
  badgeBg: "#f1f5f9",
  badgeBorder: "#cbd5e1",
  badgeText: "#334155",
  badgeHover: "#e2e8f0",
  badgeInLawBg: "#f4f4f5",
  badgeInLawText: "#52525b",
  maleColor: "#0284c7",
  maleFill: "#f0f9ff",
  femaleColor: "#db2777",
  femaleFill: "#fdf2f8",
  aliveBg: "#ecfdf5",
  aliveText: "#059669",
  aliveDot: "#10b981",
  deadBg: "#f4f4f5",
  deadText: "#71717a",
  deadDot: "#94a3b8",
  branchStroke: "#cbd5e1",
  marriageStroke: "#d97706",
  marriageCenterFill: "#ffffff",
  divorceStroke: "#94a3b8",
  divorceSlash: "#e11d48",
  avatarStatusBorder: "#ffffff",
};

const DARK_EXPORT_PALETTE: ExportPalette = {
  mode: "dark",
  pageBg: "#1d2021",
  printBg: "#282828",
  surface: "#282828",
  surfaceAlt: "#32302f",
  surfaceSubtle: "#2d2b2a",
  border: "#504945",
  borderSoft: "#3c3836",
  borderStrong: "#ebdbb2",
  text: "#ebdbb2",
  textStrong: "#fbf1c7",
  textBody: "#d5c4a1",
  textMuted: "#a89984",
  textSubtle: "#928374",
  btnBg: "#ebdbb2",
  btnHover: "#fbf1c7",
  btnText: "#282828",
  groupAccent: "#fabd2f",
  badgeBg: "#3c3836",
  badgeBorder: "#504945",
  badgeText: "#ebdbb2",
  badgeHover: "#504945",
  badgeInLawBg: "#32302f",
  badgeInLawText: "#bdae93",
  maleColor: "#83a598",
  maleFill: "#2f3b38",
  femaleColor: "#d3869b",
  femaleFill: "#3c2e35",
  aliveBg: "rgba(184, 187, 38, 0.16)",
  aliveText: "#b8bb26",
  aliveDot: "#b8bb26",
  deadBg: "#3c3836",
  deadText: "#a89984",
  deadDot: "#928374",
  branchStroke: "#665c54",
  marriageStroke: "#fabd2f",
  marriageCenterFill: "#282828",
  divorceStroke: "#928374",
  divorceSlash: "#fb4934",
  avatarStatusBorder: "#282828",
};

function getExportPalette(theme?: ExportThemeMode): ExportPalette {
  const mode: ExportThemeMode =
    theme ??
    (typeof document !== "undefined" &&
    document.documentElement.classList.contains("dark")
      ? "dark"
      : "light");
  return mode === "dark" ? DARK_EXPORT_PALETTE : LIGHT_EXPORT_PALETTE;
}

function getSpouseSummary(
  person: Person,
  peopleMap: Map<number, Person>,
  marriages: Marriage[]
): string {
  return marriages
    .filter((m) => m.husband_id === person.id || m.wife_id === person.id)
    .sort((a, b) => a.marriage_order - b.marriage_order || a.id - b.id)
    .map((m) => {
      const spId = m.husband_id === person.id ? m.wife_id : m.husband_id;
      const sp = peopleMap.get(spId);
      if (!sp) return null;
      return m.status === "divorced"
        ? `${sp.full_name} (Đã ly hôn)`
        : sp.full_name;
    })
    .filter(Boolean)
    .join("; ");
}

interface OrderedMember {
  person: Person;
  isInLaw: boolean;
  roleLabel: string;
  familyGroupKey: string;
  familyGroupTitle: string;
}

function parseNumericBirthYear(p: Person): number | null {
  const raw = p.birth_date || p.birth_year;
  if (!raw) return null;
  const m = raw.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return m ? Number(m[1]) : null;
}

function compareSiblingsByRank(a: Person, b: Person): number {
  if (a.birth_order > 0 && b.birth_order > 0 && a.birth_order !== b.birth_order) {
    return a.birth_order - b.birth_order;
  }
  const ya = parseNumericBirthYear(a);
  const yb = parseNumericBirthYear(b);
  if (ya !== null && yb !== null && ya !== yb) {
    return ya - yb;
  }
  return a.id - b.id;
}

/**
 * Sắp xếp toàn bộ thành viên theo đúng tôn ti thứ bậc gia phả:
 * - Ngành/chi anh đứng trước ngành/chi em xuyên suốt mọi đời
 * - Con cái trong cùng một gia đình nằm liền kề nhau, anh/chị trước -> em sau
 * - Vợ/chồng (dâu/rể) nằm ngay sát sau người hôn phối thuộc dòng họ
 */
function buildGenealogicalOrderedList(
  people: Person[],
  marriages: Marriage[]
): OrderedMember[] {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const placed = new Set<number>();
  const dfsList: OrderedMember[] = [];

  const hasParents = (p: Person) =>
    Boolean(
      (p.father_id && peopleMap.has(p.father_id)) ||
      (p.mother_id && peopleMap.has(p.mother_id))
    );

  const roots = people
    .filter((p) => {
      if (hasParents(p)) return false;
      const myMarriages = marriages.filter(
        (m) => m.husband_id === p.id || m.wife_id === p.id
      );
      const isInLaw = myMarriages.some((m) => {
        const spId = m.husband_id === p.id ? m.wife_id : m.husband_id;
        const sp = peopleMap.get(spId);
        return Boolean(sp && hasParents(sp));
      });
      if (isInLaw) return false;
      const isWifeOfRoot = myMarriages.some((m) => {
        if (m.wife_id !== p.id) return false;
        const husband = peopleMap.get(m.husband_id);
        return Boolean(husband && !hasParents(husband));
      });
      return !isWifeOfRoot;
    })
    .sort((a, b) => a.generation - b.generation || compareSiblingsByRank(a, b));

  const visitUnit = (
    person: Person,
    siblingRank: number | null,
    familyGroupKey: string,
    familyGroupTitle: string
  ) => {
    if (placed.has(person.id)) return;
    placed.add(person.id);

    const roleLabel =
      siblingRank === null
        ? "Gốc dòng họ"
        : siblingRank === 1
          ? "Con trưởng"
          : `Con thứ ${siblingRank}`;

    dfsList.push({
      person,
      isInLaw: false,
      roleLabel,
      familyGroupKey,
      familyGroupTitle,
    });

    const spouseEntries = marriages
      .filter((m) => m.husband_id === person.id || m.wife_id === person.id)
      .sort((a, b) => a.marriage_order - b.marriage_order || a.id - b.id)
      .map((m) => {
        const spId = m.husband_id === person.id ? m.wife_id : m.husband_id;
        const sp = peopleMap.get(spId);
        return sp && !placed.has(sp.id) ? { spouse: sp, marriage: m } : null;
      })
      .filter(
        (item): item is { spouse: Person; marriage: Marriage } => item !== null
      );

    spouseEntries.forEach(({ spouse, marriage }, idx) => {
      placed.add(spouse.id);
      const isDivorced = marriage.status === "divorced";
      let inLawBase =
        siblingRank === null
          ? spouse.gender === "M"
            ? "Chồng"
            : "Vợ"
          : spouse.gender === "M"
            ? "Con rể"
            : "Con dâu";
      if (spouseEntries.length > 1) {
        inLawBase += ` (#${idx + 1})`;
      }
      if (isDivorced) {
        inLawBase += " - Đã ly hôn";
      }

      dfsList.push({
        person: spouse,
        isInLaw: true,
        roleLabel: `${inLawBase} (${person.full_name})`,
        familyGroupKey,
        familyGroupTitle,
      });
    });

    const parentIds = new Set([
      person.id,
      ...spouseEntries.map((s) => s.spouse.id),
    ]);
    const children = people.filter(
      (p) =>
        !placed.has(p.id) &&
        ((p.father_id !== null && parentIds.has(p.father_id)) ||
          (p.mother_id !== null && parentIds.has(p.mother_id)))
    );

    // Sắp xếp con cái theo thứ tự vợ/chồng (nếu nhiều vợ/chồng), rồi anh/chị trước -> em sau
    const getSpouseOrder = (child: Person): number => {
      const idx = spouseEntries.findIndex(
        (s) => child.father_id === s.spouse.id || child.mother_id === s.spouse.id
      );
      return idx === -1 ? 999 : idx;
    };

    children.sort((a, b) => {
      const sa = getSpouseOrder(a);
      const sb = getSpouseOrder(b);
      if (sa !== sb) return sa - sb;
      return compareSiblingsByRank(a, b);
    });

    if (children.length > 0) {
      const primarySpouseNames = spouseEntries
        .map((s) => s.spouse.full_name)
        .join(" / ");
      const childGroupTitle = primarySpouseNames
        ? `Con của ${person.full_name} & ${primarySpouseNames}`
        : `Con của ${person.full_name}`;
      const childGroupKey = `fam-${person.id}`;

      children.forEach((ch, idx) => {
        const orderNum = ch.birth_order > 0 ? ch.birth_order : idx + 1;
        // Đảm bảo hiển thị đúng thứ tự thực tế trong gia đình (1 = trưởng, 2, 3...)
        const rankInFamily = idx === 0 && orderNum === 1 ? 1 : idx + 1;
        visitUnit(ch, rankInFamily, childGroupKey, childGroupTitle);
      });
    }
  };

  roots.forEach((r) => {
    visitUnit(r, null, `root-${r.id}`, "Cội nguồn dòng họ");
  });

  // Phòng trường hợp có bản ghi rời rạc chưa được gắn cha mẹ
  const leftovers = people
    .filter((p) => !placed.has(p.id))
    .sort((a, b) => a.generation - b.generation || compareSiblingsByRank(a, b));
  for (const p of leftovers) {
    placed.add(p.id);
    dfsList.push({
      person: p,
      isInLaw: false,
      roleLabel: `Đời ${p.generation}`,
      familyGroupKey: `other-${p.generation}`,
      familyGroupTitle: "Thành viên khác",
    });
  }

  // Nhóm lại theo từng Đời từ trên xuống dưới, giữ nguyên thứ tự tôn ti ngành/gia đình của DFS
  const byGen = new Map<number, OrderedMember[]>();
  for (const item of dfsList) {
    const gen = item.person.generation;
    const list = byGen.get(gen) ?? [];
    list.push(item);
    byGen.set(gen, list);
  }

  const sortedGens = [...byGen.keys()].sort((a, b) => a - b);
  const finalOrdered: OrderedMember[] = [];
  for (const g of sortedGens) {
    finalOrdered.push(...(byGen.get(g) ?? []));
  }

  return finalOrdered;
}

/** Xuất file CSV (UTF-8 BOM) mở trực tiếp trên Excel & Google Sheets, sắp xếp chuẩn thứ bậc gia phả */
export function exportFamilyCsv(people: Person[], marriages: Marriage[]) {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const ordered = buildGenealogicalOrderedList(people, marriages);

  const headers = [
    "STT",
    "Đời thứ",
    "Gia đình / Nhánh",
    "Họ và tên",
    "Vai trò / Thứ bậc",
    "Giới tính",
    "Ngày tháng năm sinh",
    "Tình trạng",
    "Ngày giỗ (Âm lịch)",
    "Bố",
    "Mẹ",
    "Vợ / Chồng",
    "Ghi chú",
  ];

  const rows = ordered.map((item, index) => {
    const p = item.person;
    const father = p.father_id ? peopleMap.get(p.father_id)?.full_name ?? "" : "";
    const mother = p.mother_id ? peopleMap.get(p.mother_id)?.full_name ?? "" : "";
    const spouses = getSpouseSummary(p, peopleMap, marriages);
    const isDeceased = Boolean(p.death_lunar);

    return [
      String(index + 1),
      String(p.generation),
      item.familyGroupTitle,
      p.full_name,
      item.roleLabel,
      p.gender === "M" ? "Nam" : "Nữ",
      p.birth_date || p.birth_year || "",
      isDeceased ? "Đã mất" : "Còn sống",
      p.death_lunar || "",
      father,
      mother,
      spouses,
      p.note || "",
    ]
      .map(escapeCsvCell)
      .join(",");
  });

  // Thêm UTF-8 BOM (\uFEFF) để Excel & Google Sheets nhận đúng tiếng Việt có dấu
  const csvContent =
    "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, `gia-pha-${getTodayStamp()}.csv`);
}

/** Xuất file JSON đầy đủ dữ liệu để sao lưu hoặc xử lý kỹ thuật */
export function exportFamilyJson(people: Person[], marriages: Marriage[]) {
  const ordered = buildGenealogicalOrderedList(people, marriages);
  const payload = {
    exported_at: new Date().toISOString(),
    total_people: people.length,
    total_marriages: marriages.length,
    people: ordered.map((o) => o.person),
    marriages,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  triggerDownload(blob, `gia-pha-${getTodayStamp()}.json`);
}

/** Mở bản trình bày gia phả dạng bảng theo từng đời, gom nhóm từng gia đình & đúng tôn ti anh trước em sau */
export function exportFamilyPrintable(
  people: Person[],
  marriages: Marriage[],
  theme?: ExportThemeMode
) {
  const palette = getExportPalette(theme);
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const ordered = buildGenealogicalOrderedList(people, marriages);
  const byGen = new Map<number, OrderedMember[]>();

  for (const item of ordered) {
    const gen = item.person.generation;
    const list = byGen.get(gen) ?? [];
    list.push(item);
    byGen.set(gen, list);
  }

  const generations = [...byGen.keys()].sort((a, b) => a - b);

  const sectionsHtml = generations
    .map((gen) => {
      const members = byGen.get(gen) ?? [];
      let lastGroupKey = "";
      const distinctGroups = new Set(members.map((m) => m.familyGroupKey)).size;

      const rowsHtml = members
        .map((item) => {
          const p = item.person;
          const father = p.father_id ? peopleMap.get(p.father_id)?.full_name : "";
          const mother = p.mother_id ? peopleMap.get(p.mother_id)?.full_name : "";
          const parents = [father, mother].filter(Boolean).join(" & ") || "—";
          const spouses = getSpouseSummary(p, peopleMap, marriages) || "—";
          const isDeceased = Boolean(p.death_lunar);
          const statusHtml = isDeceased
            ? `<span class="status-pill status-dead">Đã mất</span>${p.death_lunar && p.death_lunar !== "Chưa rõ" ? `<div class="note-sub">${escapeHtml(p.death_lunar)}</div>` : ""}`
            : `<span class="status-pill status-alive">Còn sống</span>`;

          let groupHeaderRow = "";
          if (item.familyGroupKey !== lastGroupKey) {
            lastGroupKey = item.familyGroupKey;
            if (distinctGroups > 1 || gen > 1) {
              groupHeaderRow = `
                <tr class="family-group-row">
                  <td colspan="7">${escapeHtml(item.familyGroupTitle)}</td>
                </tr>
              `;
            }
          }

          const nameCell = item.isInLaw
            ? `<span class="inlaw-indent">↳</span> <span class="member-name">${escapeHtml(p.full_name)}</span>`
            : `<strong class="member-name">${escapeHtml(p.full_name)}</strong>`;

          const genderHtml =
            p.gender === "M"
              ? `<span class="gender-m">Nam</span>`
              : `<span class="gender-f">Nữ</span>`;

          return `
            ${groupHeaderRow}
            <tr class="${item.isInLaw ? "inlaw-row" : ""}">
              <td>${nameCell}</td>
              <td><span class="role-badge ${item.isInLaw ? "role-inlaw" : ""}">${escapeHtml(item.roleLabel)}</span></td>
              <td>${genderHtml}</td>
              <td class="tabular">${escapeHtml(p.birth_date || p.birth_year || "—")}</td>
              <td>${statusHtml}</td>
              <td>${escapeHtml(parents)}</td>
              <td>${escapeHtml(spouses)}${p.note ? `<div class="note-sub">${escapeHtml(p.note)}</div>` : ""}</td>
            </tr>
          `;
        })
        .join("");

      return `
        <section class="gen-section">
          <div class="gen-header">
            <h2>Đời thứ ${gen}</h2>
            <span class="gen-count">${members.length} thành viên</span>
          </div>
          <table>
            <colgroup>
              <col style="width: 16%;" />
              <col style="width: 17%;" />
              <col style="width: 8%;" />
              <col style="width: 10%;" />
              <col style="width: 12%;" />
              <col style="width: 20%;" />
              <col style="width: 17%;" />
            </colgroup>
            <thead>
              <tr>
                <th>Họ và tên</th>
                <th>Thứ bậc / Vai trò</th>
                <th>Giới tính</th>
                <th>Ngày sinh</th>
                <th>Tình trạng</th>
                <th>Bố / Mẹ</th>
                <th>Vợ / Chồng &amp; Ghi chú</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
          </table>
        </section>
      `;
    })
    .join("");

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Danh Sách Gia Phả Theo Đời - ${getTodayStamp()}</title>
  <style>
    @page { size: A4 portrait; margin: 12mm; background: ${palette.printBg}; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html { background: ${palette.pageBg}; color-scheme: ${palette.mode}; }
    body {
      font-family: Inter, system-ui, -apple-system, sans-serif;
      color: ${palette.text};
      background: ${palette.pageBg};
      margin: 0;
      padding: 24px;
      line-height: 1.45;
    }
    .toolbar {
      max-width: 1060px;
      margin: 0 auto 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: ${palette.surface};
      border: 1px solid ${palette.border};
      border-radius: 12px;
      padding: 10px 16px;
      font-size: 13px;
      color: ${palette.textMuted};
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    .toolbar strong { color: ${palette.textStrong}; }
    .toolbar button {
      background: ${palette.btnBg};
      color: ${palette.btnText};
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .toolbar button:hover { background: ${palette.btnHover}; }
    .container {
      max-width: 1060px;
      margin: 0 auto;
      background: ${palette.surface};
      border: 1px solid ${palette.border};
      border-radius: 16px;
      padding: 32px;
      box-shadow: 0 4px 16px rgba(0,0,0,0.08);
    }
    .doc-top {
      display: flex;
      justify-content: space-between;
      align-items: flex-end;
      border-bottom: 1.5px solid ${palette.borderStrong};
      padding-bottom: 14px;
      margin-bottom: 24px;
    }
    h1 { margin: 0; color: ${palette.textStrong}; font-size: 21px; font-weight: 800; letter-spacing: -0.3px; }
    .meta { color: ${palette.textSubtle}; font-size: 12.5px; }
    .gen-section { margin-bottom: 28px; }
    .gen-header {
      display: flex;
      align-items: center;
      gap: 10px;
      margin: 0 0 10px;
    }
    h2 { margin: 0; font-size: 15px; font-weight: 700; color: ${palette.textStrong}; }
    .gen-count {
      font-size: 11px;
      font-weight: 600;
      color: ${palette.badgeText};
      background: ${palette.badgeBg};
      padding: 2px 9px;
      border-radius: 999px;
    }
    table { width: 100%; table-layout: fixed; border-collapse: collapse; font-size: 12.5px; background: ${palette.surface}; }
    th {
      background: ${palette.surfaceAlt};
      color: ${palette.textMuted};
      font-size: 11px;
      font-weight: 600;
      text-transform: uppercase;
      letter-spacing: 0.4px;
      padding: 8px 10px;
      text-align: left;
      border-top: 1px solid ${palette.border};
      border-bottom: 1px solid ${palette.border};
    }
    td {
      padding: 8px 10px;
      text-align: left;
      vertical-align: middle;
      border-bottom: 1px solid ${palette.borderSoft};
      color: ${palette.textBody};
      overflow-wrap: break-word;
    }
    .tabular { font-variant-numeric: tabular-nums; color: ${palette.textMuted}; }
    .member-name { color: ${palette.textStrong}; }
    tr.family-group-row td {
      background: ${palette.surfaceAlt};
      color: ${palette.textStrong};
      font-weight: 700;
      font-size: 11.5px;
      padding: 6px 10px;
      border-left: 3px solid ${palette.groupAccent};
      border-bottom: 1px solid ${palette.border};
    }
    tr.inlaw-row td { background: ${palette.surfaceSubtle}; color: ${palette.textMuted}; }
    .inlaw-indent { color: ${palette.textSubtle}; font-weight: 600; margin-right: 4px; }
    .role-badge {
      display: inline-block;
      font-size: 11px;
      font-weight: 600;
      color: ${palette.badgeText};
      background: ${palette.badgeBg};
      padding: 2px 8px;
      border-radius: 6px;
    }
    .role-inlaw {
      background: ${palette.badgeInLawBg};
      color: ${palette.badgeInLawText};
      font-weight: 500;
    }
    .gender-m { color: ${palette.maleColor}; font-weight: 600; font-size: 12px; white-space: nowrap; }
    .gender-f { color: ${palette.femaleColor}; font-weight: 600; font-size: 12px; white-space: nowrap; }
    .status-pill {
      display: inline-block;
      font-size: 11px;
      font-weight: 600;
      padding: 2px 8px;
      border-radius: 999px;
      white-space: nowrap;
    }
    .status-alive { background: ${palette.aliveBg}; color: ${palette.aliveText}; }
    .status-dead { background: ${palette.deadBg}; color: ${palette.deadText}; }
    .note-sub { margin-top: 2px; font-size: 11px; color: ${palette.textSubtle}; }
    @media print {
      html, body { background: ${palette.printBg}; padding: 0; }
      .toolbar { display: none; }
      .container { border: none; padding: 0; background: ${palette.printBg}; max-width: none; box-shadow: none; border-radius: 0; }
      tr { break-inside: avoid; page-break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Sắp xếp chuẩn thứ bậc: <strong>Ngành anh trước ngành em • Con cái gom theo gia đình • Vợ/chồng đứng cạnh nhau</strong></span>
    <button onclick="window.print()">In / Lưu PDF</button>
  </div>
  <div class="container">
    <div class="doc-top">
      <h1>DANH SÁCH GIA PHẢ THEO ĐỜI</h1>
      <div class="meta">Ngày xuất: ${getTodayStamp()} • Tổng: ${people.length} thành viên</div>
    </div>
    ${sectionsHtml}
  </div>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) {
    alert(
      "Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup để in/lưu PDF."
    );
    return;
  }
  win.document.write(html);
  win.document.close();
}

const MAX_PDF_TREE_WIDTH = 1360;
const MAX_PDF_HOPS = 3; // Tối đa 4 hàng thế hệ trên 1 trang A4 ngang

interface ContinuationBadge {
  targetPage: number;
  memberCount: number;
}

/** Thu thập toàn bộ nhánh hậu duệ (kèm dâu/rể) dưới `branchRoot` và độ sâu thực tế */
function collectFullSubtree(
  branchRoot: Person,
  allPeople: Person[],
  allMarriages: Marriage[],
  peopleMap: Map<number, Person>
): { people: Person[]; marriages: Marriage[]; maxHop: number } {
  const includedIds = new Set<number>();
  const queue: Array<{ id: number; hop: number }> = [
    { id: branchRoot.id, hop: 0 },
  ];
  let maxHop = 0;

  while (queue.length > 0) {
    const { id, hop } = queue.shift()!;
    if (includedIds.has(id)) continue;
    includedIds.add(id);
    if (hop > maxHop) maxHop = hop;

    const spouseIds: number[] = [];
    for (const m of allMarriages) {
      if (m.husband_id === id && peopleMap.has(m.wife_id)) {
        includedIds.add(m.wife_id);
        spouseIds.push(m.wife_id);
      } else if (m.wife_id === id && peopleMap.has(m.husband_id)) {
        includedIds.add(m.husband_id);
        spouseIds.push(m.husband_id);
      }
    }

    const parentSet = new Set([id, ...spouseIds]);
    for (const p of allPeople) {
      if (
        (p.father_id !== null && parentSet.has(p.father_id)) ||
        (p.mother_id !== null && parentSet.has(p.mother_id))
      ) {
        if (!includedIds.has(p.id)) {
          queue.push({ id: p.id, hop: hop + 1 });
        }
      }
    }
  }

  const subPeople = allPeople
    .filter((p) => includedIds.has(p.id))
    .map((p) =>
      p.id === branchRoot.id ? { ...p, father_id: null, mother_id: null } : p
    );
  const subMarriages = allMarriages.filter(
    (m) => includedIds.has(m.husband_id) && includedIds.has(m.wife_id)
  );

  return { people: subPeople, marriages: subMarriages, maxHop };
}

/**
 * Cắt lát cây từ `branchRoot` xuống tối đa `maxHops` đời.
 * Những người ở tầng biên (`hop === maxHops`) mà vẫn còn con cái bên dưới sẽ được trả về trong `cutPersons`
 * để tách sang trang tiếp theo kèm nhãn chỉ dẫn "▾ Xem Trang X".
 */
function collectSliceByHops(
  branchRoot: Person,
  maxHops: number,
  allPeople: Person[],
  allMarriages: Marriage[],
  peopleMap: Map<number, Person>,
  allowedDirectChildIds?: Set<number>
): {
  people: Person[];
  marriages: Marriage[];
  cutPersons: Person[];
} {
  const includedIds = new Set<number>();
  const cutPersonIds = new Set<number>();
  const queue: Array<{ id: number; hop: number }> = [
    { id: branchRoot.id, hop: 0 },
  ];

  while (queue.length > 0) {
    const { id, hop } = queue.shift()!;
    if (includedIds.has(id)) continue;
    includedIds.add(id);

    const spouseIds: number[] = [];
    for (const m of allMarriages) {
      if (m.husband_id === id && peopleMap.has(m.wife_id)) {
        includedIds.add(m.wife_id);
        spouseIds.push(m.wife_id);
      } else if (m.wife_id === id && peopleMap.has(m.husband_id)) {
        includedIds.add(m.husband_id);
        spouseIds.push(m.husband_id);
      }
    }

    const parentSet = new Set([id, ...spouseIds]);
    const children = allPeople
      .filter(
        (p) =>
          !includedIds.has(p.id) &&
          ((p.father_id !== null && parentSet.has(p.father_id)) ||
            (p.mother_id !== null && parentSet.has(p.mother_id))) &&
          (hop > 0 || !allowedDirectChildIds || allowedDirectChildIds.has(p.id))
      )
      .sort((a, b) => a.birth_order - b.birth_order || a.id - b.id);

    if (hop < maxHops) {
      for (const ch of children) {
        queue.push({ id: ch.id, hop: hop + 1 });
      }
    } else if (children.length > 0) {
      cutPersonIds.add(id);
    }
  }

  const subPeople = allPeople
    .filter((p) => includedIds.has(p.id))
    .map((p) =>
      p.id === branchRoot.id ? { ...p, father_id: null, mother_id: null } : p
    );
  const subMarriages = allMarriages.filter(
    (m) => includedIds.has(m.husband_id) && includedIds.has(m.wife_id)
  );
  const cutPersons = allPeople
    .filter((p) => cutPersonIds.has(p.id))
    .sort(
      (a, b) =>
        a.generation - b.generation ||
        a.birth_order - b.birth_order ||
        a.id - b.id
    );

  return { people: subPeople, marriages: subMarriages, cutPersons };
}

function measureTreeWidth(people: Person[], marriages: Marriage[]): number {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  return computeTreeLayout(people, marriages, peopleMap).width;
}

function renderTreeSvg(
  people: Person[],
  marriages: Marriage[],
  idPrefix: string,
  palette: ExportPalette,
  continuations?: Map<number, ContinuationBadge>
): { svg: string; width: number; height: number } {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const { nodes, branchPaths, marriageLines, width, height } =
    computeTreeLayout(people, marriages, peopleMap);

  const hasContinuations = Boolean(continuations && continuations.size > 0);
  const finalHeight = hasContinuations ? height + 24 : height;

  const branchesSvg = branchPaths
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="${palette.branchStroke}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" />`
    )
    .join("");

  const marriagesSvg = marriageLines
    .map((m) => {
      const isDivorced = m.marriage.status === "divorced";
      const line = `<path d="${m.pathD}" fill="none" stroke="${
        isDivorced ? palette.divorceStroke : palette.marriageStroke
      }" stroke-width="${isDivorced ? "1.8" : "2.2"}" ${
        isDivorced ? 'stroke-dasharray="5 4"' : ""
      } stroke-linecap="round" stroke-linejoin="round" />`;
      const marker = isDivorced
        ? `<g stroke="${palette.divorceSlash}" stroke-width="1.8" stroke-linecap="round">
             <line x1="${m.midX - 5}" y1="${m.midY + 6}" x2="${m.midX - 1}" y2="${m.midY - 6}" />
             <line x1="${m.midX + 1}" y1="${m.midY + 6}" x2="${m.midX + 5}" y2="${m.midY - 6}" />
           </g>`
        : `<circle cx="${m.midX}" cy="${m.midY}" r="3.2" fill="${palette.marriageCenterFill}" stroke="${palette.marriageStroke}" stroke-width="1.8" />`;
      return line + marker;
    })
    .join("");

  const clipDefs = nodes
    .map(
      ({ person, x, y }) =>
        `<clipPath id="${idPrefix}-clip-${person.id}"><circle cx="${x}" cy="${y}" r="${RADIUS - 2}" /></clipPath>`
    )
    .join("");

  const nodesSvg = nodes
    .map(({ person, x, y }) => {
      const isDeceased = Boolean(person.death_lunar);
      const ringColor =
        person.gender === "M" ? palette.maleColor : palette.femaleColor;
      const fillTint =
        person.gender === "M" ? palette.maleFill : palette.femaleFill;
      const statusColor = isDeceased ? palette.deadDot : palette.aliveDot;
      const subText =
        person.birth_date || person.birth_year || `Đời ${person.generation}`;
      const badge = continuations?.get(person.id);

      const avatarContent = person.avatar
        ? `<image href="${escapeHtml(person.avatar)}" x="${x - RADIUS + 2}" y="${y - RADIUS + 2}" width="${(RADIUS - 2) * 2}" height="${(RADIUS - 2) * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${idPrefix}-clip-${person.id})" ${isDeceased ? 'opacity="0.75"' : ""} />`
        : `<circle cx="${x}" cy="${y - 6}" r="10" fill="${ringColor}" opacity="0.4" />
           <path d="M ${x - 16} ${y + 18} C ${x - 16} ${y + 6}, ${x + 16} ${y + 6}, ${x + 16} ${y + 18}" fill="${ringColor}" opacity="0.4" clip-path="url(#${idPrefix}-clip-${person.id})" />`;

      const continuationSvg = badge
        ? `<a href="#page-${badge.targetPage}">
             <line x1="${x}" y1="${y + RADIUS + 36}" x2="${x}" y2="${y + RADIUS + 43}" stroke="${palette.branchStroke}" stroke-width="1.4" stroke-dasharray="2 2" />
             <rect x="${x - 48}" y="${y + RADIUS + 43}" width="96" height="18" rx="9" fill="${palette.badgeBg}" stroke="${palette.badgeBorder}" stroke-width="1.2" />
             <text x="${x}" y="${y + RADIUS + 55}" text-anchor="middle" font-size="9.5" font-weight="700" fill="${palette.badgeText}">▾ Xem Trang ${badge.targetPage}</text>
           </a>`
        : "";

      return `
        <g>
          <circle cx="${x}" cy="${y}" r="${RADIUS}" fill="${fillTint}" stroke="${ringColor}" stroke-width="2" />
          ${avatarContent}
          <circle cx="${x + RADIUS - 8}" cy="${y + RADIUS - 8}" r="6" fill="${statusColor}" stroke="${palette.avatarStatusBorder}" stroke-width="2" />
          <text x="${x}" y="${y + RADIUS + 18}" text-anchor="middle" font-size="11.5" font-weight="700" fill="${palette.textStrong}">${escapeHtml(person.full_name)}</text>
          <text x="${x}" y="${y + RADIUS + 33}" text-anchor="middle" font-size="10" fill="${palette.textMuted}">${escapeHtml(subText)}</text>
          ${continuationSvg}
        </g>
      `;
    })
    .join("");

  const displayMaxWidth = Math.min(width, MAX_PDF_TREE_WIDTH);
  const svg = `<svg class="tree" style="max-width:${displayMaxWidth}px" viewBox="0 0 ${width} ${finalHeight}" xmlns="http://www.w3.org/2000/svg">
    <defs>${clipDefs}</defs>
    ${branchesSvg}
    ${marriagesSvg}
    ${nodesSvg}
  </svg>`;

  return { svg, width, height: finalHeight };
}

/**
 * Mở bản in / Lưu PDF dạng Sơ đồ cây gia phả:
 * Phân trang đệ quy tự động đảm bảo MỌI trang đều có bề rộng <= MAX_PDF_TREE_WIDTH và <= 4 hàng đời,
 * kèm nhãn liên kết hai chiều ("▾ Xem Trang X" / "↰ Tiếp nối từ Trang Y") bất kể gia phả sâu bao nhiêu đời.
 */
export function exportFamilyTreePrintable(
  people: Person[],
  marriages: Marriage[],
  theme?: ExportThemeMode
) {
  const palette = getExportPalette(theme);
  const peopleMap = new Map(people.map((p) => [p.id, p]));

  interface DraftPage {
    pageNumber: number;
    title: string;
    subtitle: string;
    parentPage: DraftPage | null;
    people: Person[];
    marriages: Marriage[];
    childLinks: Array<{
      cutPersonId: number;
      memberCount: number;
      targetPage: DraftPage;
    }>;
  }

  const allDraftPages: DraftPage[] = [];

  const getDirectChildrenOfRoot = (root: Person): Person[] => {
    const spouseIds = marriages
      .filter((m) => m.husband_id === root.id || m.wife_id === root.id)
      .map((m) => (m.husband_id === root.id ? m.wife_id : m.husband_id));
    const parentSet = new Set([root.id, ...spouseIds]);
    return people
      .filter(
        (p) =>
          (p.father_id !== null && parentSet.has(p.father_id)) ||
          (p.mother_id !== null && parentSet.has(p.mother_id))
      )
      .sort((a, b) => a.birth_order - b.birth_order || a.id - b.id);
  };

  const buildBranchPages = (
    branchRoot: Person,
    codePrefix: string,
    parentPage: DraftPage | null,
    isTopRoot: boolean
  ): DraftPage => {
    const full = collectFullSubtree(branchRoot, people, marriages, peopleMap);
    const fullWidth = measureTreeWidth(full.people, full.marriages);

    const baseTitle = isTopRoot
      ? `CỘI NGUỒN: ${branchRoot.full_name.toUpperCase()}`
      : `NHÁNH ${codePrefix}: ${branchRoot.full_name.toUpperCase()}`;

    // 1. Nếu trọn nhánh vừa khít 1 trang A4 ngang (rộng <= 1360px và sâu <= 4 hàng đời) -> xuất gọn 1 trang
    if (fullWidth <= MAX_PDF_TREE_WIDTH && full.maxHop <= MAX_PDF_HOPS) {
      const page: DraftPage = {
        pageNumber: 0,
        title: baseTitle,
        subtitle: `Đời ${branchRoot.generation} • ${full.people.length} thành viên trong nhánh`,
        parentPage,
        people: full.people,
        marriages: full.marriages,
        childLinks: [],
      };
      allDraftPages.push(page);
      return page;
    }

    // 2. Thử cắt lát 3 hàng đời (hop <= 2: Gốc -> Con -> Cháu) nếu vừa bề rộng trang
    if (full.maxHop >= 2) {
      const slice2 = collectSliceByHops(
        branchRoot,
        2,
        people,
        marriages,
        peopleMap
      );
      if (measureTreeWidth(slice2.people, slice2.marriages) <= MAX_PDF_TREE_WIDTH) {
        const page: DraftPage = {
          pageNumber: 0,
          title: `${baseTitle} (TỔNG QUAN)`,
          subtitle: `Đời ${branchRoot.generation}–${branchRoot.generation + 2} • Tổng toàn nhánh: ${full.people.length} thành viên`,
          parentPage,
          people: slice2.people,
          marriages: slice2.marriages,
          childLinks: [],
        };
        allDraftPages.push(page);

        slice2.cutPersons.forEach((cp, idx) => {
          const subCode = codePrefix ? `${codePrefix}.${idx + 1}` : `${idx + 1}`;
          const subFull = collectFullSubtree(cp, people, marriages, peopleMap);
          const target = buildBranchPages(cp, subCode, page, false);
          page.childLinks.push({
            cutPersonId: cp.id,
            memberCount: subFull.people.length,
            targetPage: target,
          });
        });

        return page;
      }
    }

    // 3. Thử cắt lát 2 hàng đời (hop <= 1: Gốc -> Các con trực tiếp)
    const slice1 = collectSliceByHops(
      branchRoot,
      1,
      people,
      marriages,
      peopleMap
    );
    if (measureTreeWidth(slice1.people, slice1.marriages) <= MAX_PDF_TREE_WIDTH) {
      const page: DraftPage = {
        pageNumber: 0,
        title: `${baseTitle} (TỔNG QUAN)`,
        subtitle: `Đời ${branchRoot.generation}–${branchRoot.generation + 1} • Tổng toàn nhánh: ${full.people.length} thành viên`,
        parentPage,
        people: slice1.people,
        marriages: slice1.marriages,
        childLinks: [],
      };
      allDraftPages.push(page);

      slice1.cutPersons.forEach((cp, idx) => {
        const subCode = codePrefix ? `${codePrefix}.${idx + 1}` : `${idx + 1}`;
        const subFull = collectFullSubtree(cp, people, marriages, peopleMap);
        const target = buildBranchPages(cp, subCode, page, false);
        page.childLinks.push({
          cutPersonId: cp.id,
          memberCount: subFull.people.length,
          targetPage: target,
        });
      });

      return page;
    }

    // 4. Đông con trên cùng 1 hàng (ngay cả 2 hàng đời vẫn rộng > 1360px) -> tự chia các con thành từng cụm vừa khít trang A4
    const directChildren = getDirectChildrenOfRoot(branchRoot);
    const chunks: Person[][] = [];
    let currentChunk: Person[] = [];

    for (const ch of directChildren) {
      const candidate = [...currentChunk, ch];
      const testSlice = collectSliceByHops(
        branchRoot,
        1,
        people,
        marriages,
        peopleMap,
        new Set(candidate.map((c) => c.id))
      );
      if (
        currentChunk.length > 0 &&
        measureTreeWidth(testSlice.people, testSlice.marriages) >
        MAX_PDF_TREE_WIDTH
      ) {
        chunks.push(currentChunk);
        currentChunk = [ch];
      } else {
        currentChunk = candidate;
      }
    }
    if (currentChunk.length > 0) chunks.push(currentChunk);

    let firstChunkPage: DraftPage | null = null;
    let globalChildIdx = 0;

    chunks.forEach((chunk, chunkIdx) => {
      const chunkSlice = collectSliceByHops(
        branchRoot,
        1,
        people,
        marriages,
        peopleMap,
        new Set(chunk.map((c) => c.id))
      );
      const page: DraftPage = {
        pageNumber: 0,
        title: `${baseTitle} (PHẦN ${chunkIdx + 1}/${chunks.length})`,
        subtitle: `Đời ${branchRoot.generation}–${branchRoot.generation + 1} • Các con từ thứ ${globalChildIdx + 1} đến ${globalChildIdx + chunk.length}`,
        parentPage,
        people: chunkSlice.people,
        marriages: chunkSlice.marriages,
        childLinks: [],
      };
      allDraftPages.push(page);
      if (!firstChunkPage) firstChunkPage = page;

      const cutSet = new Set(chunkSlice.cutPersons.map((p) => p.id));
      chunk.forEach((ch) => {
        globalChildIdx += 1;
        if (!cutSet.has(ch.id)) return;
        const subCode = codePrefix
          ? `${codePrefix}.${globalChildIdx}`
          : `${globalChildIdx}`;
        const subFull = collectFullSubtree(ch, people, marriages, peopleMap);
        const target = buildBranchPages(ch, subCode, page, false);
        page.childLinks.push({
          cutPersonId: ch.id,
          memberCount: subFull.people.length,
          targetPage: target,
        });
      });
    });

    return firstChunkPage!;
  };

  // Kiểm tra nếu toàn bộ gia phả nhỏ gọn vừa ngay 1 trang
  const maxGen = Math.max(...people.map((p) => p.generation));
  const minGen = Math.min(...people.map((p) => p.generation));
  if (
    measureTreeWidth(people, marriages) <= MAX_PDF_TREE_WIDTH &&
    maxGen - minGen <= MAX_PDF_HOPS
  ) {
    allDraftPages.push({
      pageNumber: 1,
      title: "SƠ ĐỒ CÂY GIA PHẢ DÒNG HỌ",
      subtitle: `Tổng: ${people.length} thành viên`,
      parentPage: null,
      people,
      marriages,
      childLinks: [],
    });
  } else {
    // Tìm các cụ gốc đời đầu giống thuật toán dựng cây
    const hasParents = (p: Person) =>
      Boolean(
        (p.father_id && peopleMap.has(p.father_id)) ||
        (p.mother_id && peopleMap.has(p.mother_id))
      );
    const topRoots = people.filter((p) => {
      if (hasParents(p)) return false;
      const myMarriages = marriages.filter(
        (m) => m.husband_id === p.id || m.wife_id === p.id
      );
      const isInLaw = myMarriages.some((m) => {
        const spId = m.husband_id === p.id ? m.wife_id : m.husband_id;
        const sp = peopleMap.get(spId);
        return Boolean(sp && hasParents(sp));
      });
      if (isInLaw) return false;
      const isWifeOfRoot = myMarriages.some((m) => {
        if (m.wife_id !== p.id) return false;
        const husband = peopleMap.get(m.husband_id);
        return Boolean(husband && !hasParents(husband));
      });
      return !isWifeOfRoot;
    });

    topRoots.forEach((root, idx) => {
      const prefix = topRoots.length > 1 ? String(idx + 1) : "";
      buildBranchPages(root, prefix, null, true);
    });
  }

  // Đánh số trang 1..N sau khi đã gom đủ toàn bộ cây đệ quy
  allDraftPages.forEach((pg, idx) => {
    pg.pageNumber = idx + 1;
  });

  const legendSvg = `
    <div class="legend">
      <span class="legend-item">
        <svg width="24" height="10"><line x1="0" y1="5" x2="24" y2="5" stroke="${palette.marriageStroke}" stroke-width="2.2" /></svg>
        Vợ chồng
      </span>
      <span class="legend-item">
        <svg width="28" height="12">
          <line x1="0" y1="6" x2="28" y2="6" stroke="${palette.divorceStroke}" stroke-width="1.8" stroke-dasharray="5 3" />
          <line x1="11" y1="11" x2="14" y2="1" stroke="${palette.divorceSlash}" stroke-width="1.8" />
          <line x1="15" y1="11" x2="18" y2="1" stroke="${palette.divorceSlash}" stroke-width="1.8" />
        </svg>
        Đã ly hôn
      </span>
      <span class="legend-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="${palette.aliveDot}" /></svg>
        Còn sống
      </span>
      <span class="legend-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="4.5" fill="${palette.deadDot}" /></svg>
        Đã mất
      </span>
      <span class="legend-item">
        <svg width="18" height="12"><rect x="1" y="1" width="16" height="10" rx="5" fill="${palette.badgeBg}" stroke="${palette.badgeBorder}" stroke-width="1.2" /></svg>
        Nhánh xem tiếp ở trang sau
      </span>
    </div>
  `;

  const pagesHtml = allDraftPages
    .map((pg) => {
      const contMap = new Map<number, ContinuationBadge>();
      for (const link of pg.childLinks) {
        contMap.set(link.cutPersonId, {
          targetPage: link.targetPage.pageNumber,
          memberCount: link.memberCount,
        });
      }
      const rendered = renderTreeSvg(
        pg.people,
        pg.marriages,
        `pg-${pg.pageNumber}`,
        palette,
        contMap
      );
      const backBadge = pg.parentPage
        ? `<a class="back-link" href="#page-${pg.parentPage.pageNumber}">↰ Tiếp nối từ Trang ${pg.parentPage.pageNumber}</a>`
        : "";

      return `
      <section class="sheet" id="page-${pg.pageNumber}">
        <div class="header">
          <div>
            <div class="title-row">
              <h1>${escapeHtml(pg.title)}</h1>
              ${backBadge}
            </div>
            <div class="sub">${escapeHtml(pg.subtitle)}</div>
          </div>
          <div class="meta">Trang ${pg.pageNumber}/${allDraftPages.length} • Ngày xuất: ${getTodayStamp()}</div>
        </div>
        <div class="tree-wrap">${rendered.svg}</div>
        ${legendSvg}
      </section>
    `;
    })
    .join("");

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Sơ Đồ Cây Gia Phả - ${getTodayStamp()}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; background: ${palette.printBg}; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    html { scroll-behavior: smooth; background: ${palette.pageBg}; color-scheme: ${palette.mode}; }
    body {
      font-family: Inter, system-ui, -apple-system, sans-serif;
      color: ${palette.text};
      background: ${palette.pageBg};
      margin: 0;
      padding: 20px;
    }
    .toolbar {
      max-width: 1120px;
      margin: 0 auto 16px;
      display: flex;
      justify-content: space-between;
      align-items: center;
      gap: 12px;
      background: ${palette.surface};
      border: 1px solid ${palette.border};
      border-radius: 12px;
      padding: 10px 16px;
      font-size: 13px;
      color: ${palette.textMuted};
      box-shadow: 0 1px 3px rgba(0,0,0,0.08);
    }
    .toolbar strong { color: ${palette.textStrong}; }
    .toolbar button {
      background: ${palette.btnBg};
      color: ${palette.btnText};
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-size: 12.5px;
      font-weight: 600;
      cursor: pointer;
      white-space: nowrap;
    }
    .toolbar button:hover { background: ${palette.btnHover}; }
    .sheet {
      max-width: 1120px;
      margin: 0 auto 24px;
      background: ${palette.surface};
      border: 1px solid ${palette.border};
      border-radius: 16px;
      padding: 22px 26px;
      page-break-after: always;
      break-after: page;
      box-shadow: 0 4px 16px rgba(0,0,0,0.08);
    }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: flex-start;
      gap: 12px;
      border-bottom: 1.5px solid ${palette.border};
      padding-bottom: 12px;
      margin-bottom: 16px;
    }
    .title-row {
      display: flex;
      flex-wrap: wrap;
      align-items: center;
      gap: 10px;
    }
    h1 { margin: 0; color: ${palette.textStrong}; font-size: 17px; font-weight: 800; letter-spacing: -0.2px; }
    .back-link {
      display: inline-flex;
      align-items: center;
      font-size: 11px;
      font-weight: 600;
      color: ${palette.badgeText};
      background: ${palette.badgeBg};
      border: 1px solid ${palette.badgeBorder};
      border-radius: 999px;
      padding: 2px 10px;
      text-decoration: none;
    }
    .back-link:hover { background: ${palette.badgeHover}; }
    .sub { color: ${palette.textMuted}; font-size: 12px; margin-top: 4px; }
    .meta { color: ${palette.textSubtle}; font-size: 12px; white-space: nowrap; }
    .tree-wrap {
      width: 100%;
      display: flex;
      justify-content: center;
      align-items: center;
      min-height: 300px;
      overflow: hidden;
    }
    svg.tree {
      width: 100%;
      height: auto;
      max-height: 70vh;
    }
    svg.tree a { cursor: pointer; text-decoration: none; }
    .legend {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px solid ${palette.borderSoft};
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      justify-content: center;
      font-size: 11px;
      color: ${palette.textMuted};
    }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    @media print {
      html, body { background: ${palette.printBg}; padding: 0; }
      .toolbar { display: none; }
      .sheet {
        max-width: 100%;
        border: none;
        border-radius: 0;
        padding: 0;
        margin: 0;
        box-shadow: none;
        background: ${palette.printBg};
      }
      svg.tree { max-height: 156mm; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Đã tự động phân trang đệ quy thành <strong>${allDraftPages.length} trang</strong> (mỗi trang vừa khít A4 ngang, có nhãn chỉ dẫn trang nối tiếp giữa các nhánh).</span>
    <button onclick="window.print()">In / Lưu PDF</button>
  </div>
  ${pagesHtml}
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) {
    alert(
      "Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup để in/lưu PDF."
    );
    return;
  }
  win.document.write(html);
  win.document.close();
}
