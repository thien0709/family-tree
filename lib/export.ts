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

/** Xuất file CSV (UTF-8 BOM) mở trực tiếp trên Excel & Google Sheets chuẩn tiếng Việt */
export function exportFamilyCsv(people: Person[], marriages: Marriage[]) {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const headers = [
    "ID",
    "Đời thứ",
    "Họ và tên",
    "Giới tính",
    "Thứ tự con",
    "Ngày tháng năm sinh",
    "Tình trạng",
    "Ngày giỗ (Âm lịch)",
    "Bố",
    "Mẹ",
    "Vợ / Chồng",
    "Ghi chú",
  ];

  const rows = [...people]
    .sort((a, b) => a.generation - b.generation || a.birth_order - b.birth_order || a.id - b.id)
    .map((p) => {
      const father = p.father_id ? peopleMap.get(p.father_id)?.full_name ?? "" : "";
      const mother = p.mother_id ? peopleMap.get(p.mother_id)?.full_name ?? "" : "";
      const spouses = getSpouseSummary(p, peopleMap, marriages);
      const isDeceased = Boolean(p.death_lunar);

      return [
        String(p.id),
        String(p.generation),
        p.full_name,
        p.gender === "M" ? "Nam" : "Nữ",
        String(p.birth_order),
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
  const csvContent = "\uFEFF" + [headers.map(escapeCsvCell).join(","), ...rows].join("\r\n");
  const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
  triggerDownload(blob, `gia-pha-${getTodayStamp()}.csv`);
}

/** Xuất file JSON đầy đủ dữ liệu để sao lưu hoặc xử lý kỹ thuật */
export function exportFamilyJson(people: Person[], marriages: Marriage[]) {
  const payload = {
    exported_at: new Date().toISOString(),
    total_people: people.length,
    total_marriages: marriages.length,
    people: people.map(({ deleted_at: _unused, ...rest }) => {
      void _unused;
      return rest;
    }),
    marriages,
  };
  const blob = new Blob([JSON.stringify(payload, null, 2)], {
    type: "application/json;charset=utf-8;",
  });
  triggerDownload(blob, `gia-pha-${getTodayStamp()}.json`);
}

/** Mở bản trình bày gia phả đẹp theo từng đời để In hoặc Lưu PDF */
export function exportFamilyPrintable(people: Person[], marriages: Marriage[]) {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const byGen = new Map<number, Person[]>();

  for (const p of people) {
    const list = byGen.get(p.generation) ?? [];
    list.push(p);
    byGen.set(p.generation, list);
  }

  const generations = [...byGen.keys()].sort((a, b) => a - b);

  const sectionsHtml = generations
    .map((gen) => {
      const members = (byGen.get(gen) ?? []).sort(
        (a, b) => a.birth_order - b.birth_order || a.id - b.id
      );
      const rowsHtml = members
        .map((p) => {
          const father = p.father_id ? peopleMap.get(p.father_id)?.full_name : "";
          const mother = p.mother_id ? peopleMap.get(p.mother_id)?.full_name : "";
          const parents = [father, mother].filter(Boolean).join(" & ") || "—";
          const spouses = getSpouseSummary(p, peopleMap, marriages) || "—";
          const status = p.death_lunar
            ? `Đã mất (${p.death_lunar})`
            : "Còn sống";

          return `
            <tr>
              <td><strong>${escapeHtml(p.full_name)}</strong></td>
              <td>${p.gender === "M" ? "Nam" : "Nữ"}</td>
              <td>${escapeHtml(p.birth_date || p.birth_year || "Chưa rõ")}</td>
              <td>${escapeHtml(status)}</td>
              <td>${escapeHtml(parents)}</td>
              <td>${escapeHtml(spouses)}</td>
              <td>${escapeHtml(p.note || "")}</td>
            </tr>
          `;
        })
        .join("");

      return `
        <section>
          <h2>Đời thứ ${gen} (${members.length} thành viên)</h2>
          <table>
            <thead>
              <tr>
                <th>Họ và tên</th>
                <th>Giới tính</th>
                <th>Ngày sinh</th>
                <th>Tình trạng</th>
                <th>Bố / Mẹ</th>
                <th>Vợ / Chồng</th>
                <th>Ghi chú</th>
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
  <title>Gia Phả Dòng Họ - ${getTodayStamp()}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; color: #282828; background: #fbf1c7; margin: 0; padding: 28px; }
    .container { max-width: 1000px; margin: 0 auto; background: #f9f5d7; border: 1px solid #d5c4a1; border-radius: 14px; padding: 28px; }
    h1 { margin: 0 0 6px; color: #9d0006; font-size: 24px; }
    .meta { color: #665c54; font-size: 13px; margin-bottom: 24px; }
    h2 { margin: 22px 0 10px; font-size: 16px; color: #b57614; border-bottom: 1px solid #d5c4a1; padding-bottom: 4px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; background: #fffdf5; }
    th, td { border: 1px solid #d5c4a1; padding: 8px 10px; text-align: left; vertical-align: top; }
    th { background: #f2e5bc; color: #3c3836; font-weight: 600; }
    @media print {
      body { background: #fff; padding: 0; }
      .container { border: none; padding: 0; background: #fff; }
      section { break-inside: avoid; }
    }
  </style>
</head>
<body>
  <div class="container">
    <h1>GIA PHẢ DÒNG HỌ</h1>
    <div class="meta">Ngày xuất: ${getTodayStamp()} • Tổng số thành viên: ${people.length}</div>
    ${sectionsHtml}
  </div>
  <script>window.onload = () => window.print();</script>
</body>
</html>`;

  const win = window.open("", "_blank");
  if (!win) {
    alert("Trình duyệt đang chặn cửa sổ bật lên. Vui lòng cho phép popup để in/lưu PDF.");
    return;
  }
  win.document.write(html);
  win.document.close();
}

function collectBranchSubset(
  branchRoot: Person,
  allPeople: Person[],
  allMarriages: Marriage[],
  peopleMap: Map<number, Person>
): { people: Person[]; marriages: Marriage[] } {
  const includedIds = new Set<number>();
  const queue: number[] = [branchRoot.id];

  while (queue.length > 0) {
    const id = queue.shift()!;
    if (includedIds.has(id)) continue;
    includedIds.add(id);

    // Thêm vợ/chồng của người này
    for (const m of allMarriages) {
      if (m.husband_id === id && peopleMap.has(m.wife_id)) {
        includedIds.add(m.wife_id);
      } else if (m.wife_id === id && peopleMap.has(m.husband_id)) {
        includedIds.add(m.husband_id);
      }
    }

    // Thêm tất cả con cái
    for (const p of allPeople) {
      if (p.father_id === id || p.mother_id === id) {
        if (!includedIds.has(p.id)) queue.push(p.id);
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

  return { people: subPeople, marriages: subMarriages };
}

function renderTreeSvg(
  people: Person[],
  marriages: Marriage[],
  idPrefix: string
): { svg: string; width: number; height: number } {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const { nodes, branchPaths, marriageLines, width, height } =
    computeTreeLayout(people, marriages, peopleMap);

  const branchesSvg = branchPaths
    .map(
      (d) =>
        `<path d="${d}" fill="none" stroke="#a89984" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" />`
    )
    .join("");

  const marriagesSvg = marriageLines
    .map((m) => {
      const isDivorced = m.marriage.status === "divorced";
      const line = `<path d="${m.pathD}" fill="none" stroke="${
        isDivorced ? "#928374" : "#d79921"
      }" stroke-width="${isDivorced ? "2" : "2.5"}" ${
        isDivorced ? 'stroke-dasharray="6 4"' : ""
      } stroke-linecap="round" stroke-linejoin="round" />`;
      const marker = isDivorced
        ? `<g stroke="#cc241d" stroke-width="2" stroke-linecap="round">
             <line x1="${m.midX - 5}" y1="${m.midY + 6}" x2="${m.midX - 1}" y2="${m.midY - 6}" />
             <line x1="${m.midX + 1}" y1="${m.midY + 6}" x2="${m.midX + 5}" y2="${m.midY - 6}" />
           </g>`
        : `<circle cx="${m.midX}" cy="${m.midY}" r="3.5" fill="#f9f5d7" stroke="#d79921" stroke-width="2" />`;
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
      const ringColor = person.gender === "M" ? "#076678" : "#8f3f71";
      const statusColor = isDeceased ? "#7c6f64" : "#79740e";
      const subText =
        person.birth_date || person.birth_year || `Đời ${person.generation}`;

      const avatarContent = person.avatar
        ? `<image href="${escapeHtml(person.avatar)}" x="${x - RADIUS + 2}" y="${y - RADIUS + 2}" width="${(RADIUS - 2) * 2}" height="${(RADIUS - 2) * 2}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${idPrefix}-clip-${person.id})" ${isDeceased ? 'opacity="0.78"' : ""} />`
        : `<circle cx="${x}" cy="${y - 6}" r="10" fill="${ringColor}" opacity="0.45" />
           <path d="M ${x - 16} ${y + 18} C ${x - 16} ${y + 6}, ${x + 16} ${y + 6}, ${x + 16} ${y + 18}" fill="${ringColor}" opacity="0.45" clip-path="url(#${idPrefix}-clip-${person.id})" />`;

      return `
        <g>
          <circle cx="${x}" cy="${y}" r="${RADIUS}" fill="#f2e5bc" stroke="${ringColor}" stroke-width="2.5" />
          ${avatarContent}
          <circle cx="${x + RADIUS - 8}" cy="${y + RADIUS - 8}" r="6.5" fill="${statusColor}" stroke="#f9f5d7" stroke-width="2" />
          <text x="${x}" y="${y + RADIUS + 18}" text-anchor="middle" font-size="11.5" font-weight="700" fill="#282828">${escapeHtml(person.full_name)}</text>
          <text x="${x}" y="${y + RADIUS + 33}" text-anchor="middle" font-size="10" fill="#665c54">${escapeHtml(subText)}</text>
        </g>
      `;
    })
    .join("");

  const svg = `<svg class="tree" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>${clipDefs}</defs>
    ${branchesSvg}
    ${marriagesSvg}
    ${nodesSvg}
  </svg>`;

  return { svg, width, height };
}

/** Mở bản in / Lưu PDF dạng Sơ đồ cây gia phả: tự động tách từng Chi/Nhánh thành nhiều trang A4 rõ nét khi gia phả lớn */
export function exportFamilyTreePrintable(
  people: Person[],
  marriages: Marriage[]
) {
  const peopleMap = new Map(people.map((p) => [p.id, p]));
  const fullRendered = renderTreeSvg(people, marriages, "full");

  interface PageSpec {
    title: string;
    subtitle: string;
    svg: string;
  }

  const pages: PageSpec[] = [];

  if (fullRendered.width <= 1500) {
    // Cây nhỏ gọn -> in trên 1 trang duy nhất là đã rất to và rõ
    pages.push({
      title: "SƠ ĐỒ CÂY GIA PHẢ DÒNG HỌ",
      subtitle: `Tổng: ${people.length} thành viên`,
      svg: fullRendered.svg,
    });
  } else {
    // Cây lớn -> Trang 1: Tổng quan (Đời 1 -> Đời 2), các trang sau: Mỗi Chi 1 trang riêng rõ nét
    const minGen = Math.min(...people.map((p) => p.generation));
    const overviewPeople = people.filter((p) => p.generation <= minGen + 1);
    const overviewIds = new Set(overviewPeople.map((p) => p.id));
    const overviewMarriages = marriages.filter(
      (m) => overviewIds.has(m.husband_id) && overviewIds.has(m.wife_id)
    );
    const overviewRendered = renderTreeSvg(
      overviewPeople,
      overviewMarriages,
      "overview"
    );

    pages.push({
      title: "TRANG TỔNG QUAN CÁC CHI (ĐỜI 1 – ĐỜI 2)",
      subtitle: `Toàn dòng họ: ${people.length} thành viên • Chi tiết từng chi ở các trang sau`,
      svg: overviewRendered.svg,
    });

    // Tìm các Trưởng Chi (con trực hệ của Đời 1)
    const branchHeads = people
      .filter(
        (p) =>
          p.generation === minGen + 1 &&
          ((p.father_id && peopleMap.has(p.father_id)) ||
            (p.mother_id && peopleMap.has(p.mother_id)))
      )
      .sort((a, b) => a.birth_order - b.birth_order || a.id - b.id);

    branchHeads.forEach((head, idx) => {
      const subset = collectBranchSubset(head, people, marriages, peopleMap);
      const rendered = renderTreeSvg(
        subset.people,
        subset.marriages,
        `chi-${idx + 1}`
      );

      // Nếu 1 chi vẫn quá rộng (> 2200px), chia tiếp theo các nhánh con đời 3
      if (rendered.width > 2200) {
        const subOverviewPeople = subset.people.filter(
          (p) => p.generation <= head.generation + 1
        );
        const subOverviewIds = new Set(subOverviewPeople.map((p) => p.id));
        const subOverviewMarriages = subset.marriages.filter(
          (m) => subOverviewIds.has(m.husband_id) && subOverviewIds.has(m.wife_id)
        );
        pages.push({
          title: `CHI ${idx + 1}: ${head.full_name.toUpperCase()} (TỔNG QUAN)`,
          subtitle: `${subset.people.length} thành viên • Các nhánh nhỏ ở trang kế tiếp`,
          svg: renderTreeSvg(
            subOverviewPeople,
            subOverviewMarriages,
            `chi-${idx + 1}-ov`
          ).svg,
        });

        const subHeads = subset.people
          .filter(
            (p) =>
              p.generation === head.generation + 1 &&
              (p.father_id === head.id || p.mother_id === head.id)
          )
          .sort((a, b) => a.birth_order - b.birth_order || a.id - b.id);

        subHeads.forEach((sh, sIdx) => {
          const sub2 = collectBranchSubset(sh, people, marriages, peopleMap);
          if (sub2.people.length <= 2) return;
          pages.push({
            title: `CHI ${idx + 1}.${sIdx + 1}: NHÁNH ${sh.full_name.toUpperCase()}`,
            subtitle: `Thuộc chi ${head.full_name} • ${sub2.people.length} thành viên`,
            svg: renderTreeSvg(
              sub2.people,
              sub2.marriages,
              `chi-${idx + 1}-${sIdx + 1}`
            ).svg,
          });
        });
      } else {
        pages.push({
          title: `CHI ${idx + 1}: ${head.full_name.toUpperCase()}`,
          subtitle: `${subset.people.length} thành viên trong nhánh`,
          svg: rendered.svg,
        });
      }
    });
  }

  const legendSvg = `
    <div class="legend">
      <span class="legend-item">
        <svg width="24" height="10"><line x1="0" y1="5" x2="24" y2="5" stroke="#d79921" stroke-width="2.5" /></svg>
        Vợ chồng
      </span>
      <span class="legend-item">
        <svg width="28" height="12">
          <line x1="0" y1="6" x2="28" y2="6" stroke="#928374" stroke-width="2" stroke-dasharray="5 3" />
          <line x1="11" y1="11" x2="14" y2="1" stroke="#cc241d" stroke-width="1.8" />
          <line x1="15" y1="11" x2="18" y2="1" stroke="#cc241d" stroke-width="1.8" />
        </svg>
        Đã ly hôn
      </span>
      <span class="legend-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#79740e" /></svg>
        Còn sống
      </span>
      <span class="legend-item">
        <svg width="12" height="12"><circle cx="6" cy="6" r="5" fill="#7c6f64" /></svg>
        Đã mất
      </span>
    </div>
  `;

  const pagesHtml = pages
    .map(
      (pg, idx) => `
      <section class="sheet">
        <div class="header">
          <div>
            <h1>${escapeHtml(pg.title)}</h1>
            <div class="sub">${escapeHtml(pg.subtitle)}</div>
          </div>
          <div class="meta">Trang ${idx + 1}/${pages.length} • Ngày xuất: ${getTodayStamp()}</div>
        </div>
        <div class="tree-wrap">${pg.svg}</div>
        ${legendSvg}
      </section>
    `
    )
    .join("");

  const html = `<!doctype html>
<html lang="vi">
<head>
  <meta charset="utf-8" />
  <title>Sơ Đồ Cây Gia Phả - ${getTodayStamp()}</title>
  <style>
    @page { size: A4 landscape; margin: 10mm; }
    * { box-sizing: border-box; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    body {
      font-family: system-ui, -apple-system, sans-serif;
      color: #282828;
      background: #fbf1c7;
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
      background: #f2e5bc;
      border: 1px solid #d5c4a1;
      border-radius: 12px;
      padding: 10px 16px;
      font-size: 13px;
    }
    .toolbar button {
      background: #cc241d;
      color: #fbf1c7;
      border: none;
      border-radius: 8px;
      padding: 8px 16px;
      font-weight: 600;
      cursor: pointer;
    }
    .toolbar button:hover { background: #9d0006; }
    .sheet {
      max-width: 1120px;
      margin: 0 auto 24px;
      background: #f9f5d7;
      border: 1px solid #d5c4a1;
      border-radius: 14px;
      padding: 20px 24px;
      page-break-after: always;
      break-after: page;
    }
    .sheet:last-child { page-break-after: auto; break-after: auto; }
    .header {
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      border-bottom: 1px solid #d5c4a1;
      padding-bottom: 10px;
      margin-bottom: 14px;
    }
    h1 { margin: 0; color: #9d0006; font-size: 18px; letter-spacing: 0.4px; }
    .sub { color: #665c54; font-size: 12px; margin-top: 3px; }
    .meta { color: #665c54; font-size: 12px; white-space: nowrap; }
    .tree-wrap {
      width: 100%;
      display: flex;
      justify-content: center;
      overflow: hidden;
    }
    svg.tree {
      width: 100%;
      height: auto;
      max-height: 70vh;
    }
    .legend {
      margin-top: 12px;
      padding-top: 10px;
      border-top: 1px dashed #d5c4a1;
      display: flex;
      flex-wrap: wrap;
      gap: 18px;
      justify-content: center;
      font-size: 11px;
      color: #665c54;
    }
    .legend-item { display: inline-flex; align-items: center; gap: 6px; }
    @media print {
      body { background: #fff; padding: 0; }
      .toolbar { display: none; }
      .sheet {
        max-width: 100%;
        border: none;
        border-radius: 0;
        padding: 0;
        margin: 0;
        background: #fff;
      }
      svg.tree { max-height: 158mm; }
    }
  </style>
</head>
<body>
  <div class="toolbar">
    <span>Đã tự động chia thành <strong>${pages.length} trang</strong> theo từng Chi/Nhánh để chữ to và rõ nét khi in A4 ngang.</span>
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
