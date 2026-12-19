import type { Person, Marriage } from "@/lib/turso";

interface AncestorPath {
  ancestorId: number;
  steps: number;
  /** Nhánh đầu tiên từ người xuất phát: đi qua bố (paternal) hay mẹ (maternal) */
  firstStepSide: "paternal" | "maternal" | null;
  /** ID người con nằm ngay dưới tổ tiên chung trên nhánh này */
  childUnderAncestorId: number | null;
}

function parseBirthYear(p: Person): number | null {
  const raw = p.birth_date || p.birth_year;
  if (!raw) return null;
  const match = raw.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return match ? Number(match[1]) : null;
}

/**
 * So sánh thứ bậc giữa 2 anh/chị/em cùng cha mẹ.
 * Trả về < 0 nếu `a` là anh/chị (lớn hơn `b`), > 0 nếu `a` là em.
 */
function compareRank(a: Person, b: Person): number {
  if (a.birth_order > 0 && b.birth_order > 0 && a.birth_order !== b.birth_order) {
    return a.birth_order - b.birth_order;
  }
  const yearA = parseBirthYear(a);
  const yearB = parseBirthYear(b);
  if (yearA !== null && yearB !== null && yearA !== yearB) {
    return yearA - yearB;
  }
  return a.id - b.id;
}

function getSpouseIds(personId: number, marriages: Marriage[]): number[] {
  return marriages
    .filter((m) => m.husband_id === personId || m.wife_id === personId)
    .sort((a, b) => a.marriage_order - b.marriage_order)
    .map((m) => (m.husband_id === personId ? m.wife_id : m.husband_id));
}

function collectAncestors(
  start: Person,
  peopleMap: Map<number, Person>
): Map<number, AncestorPath> {
  const result = new Map<number, AncestorPath>();
  const queue: Array<{
    person: Person;
    steps: number;
    firstStepSide: "paternal" | "maternal" | null;
    prevId: number | null;
  }> = [{ person: start, steps: 0, firstStepSide: null, prevId: null }];

  while (queue.length > 0) {
    const { person, steps, firstStepSide, prevId } = queue.shift()!;
    if (result.has(person.id)) continue;

    result.set(person.id, {
      ancestorId: person.id,
      steps,
      firstStepSide,
      childUnderAncestorId: prevId,
    });

    if (person.father_id) {
      const father = peopleMap.get(person.father_id);
      if (father && !result.has(father.id)) {
        queue.push({
          person: father,
          steps: steps + 1,
          firstStepSide: firstStepSide ?? "paternal",
          prevId: person.id,
        });
      }
    }

    if (person.mother_id) {
      const mother = peopleMap.get(person.mother_id);
      if (mother && !result.has(mother.id)) {
        queue.push({
          person: mother,
          steps: steps + 1,
          firstStepSide: firstStepSide ?? "maternal",
          prevId: person.id,
        });
      }
    }
  }

  return result;
}

/**
 * Tìm quan hệ huyết thống giữa `focus` (Tôi) và `target` theo chuẩn miền Trung (Hà Tĩnh):
 * - Anh trai bố: Bác (vợ: Bác gái)
 * - Em trai bố: Chú (vợ: Thím)
 * - Chị/em gái bố: O (chồng: Dượng)
 * - Anh/em trai mẹ: Cậu (vợ: Mợ)
 * - Chị/em gái mẹ: Dì (chồng: Dượng)
 */
function getBloodRelation(
  focus: Person,
  target: Person,
  peopleMap: Map<number, Person>
): string | null {
  if (focus.id === target.id) return "Tôi";

  const focusAnc = collectAncestors(focus, peopleMap);
  const targetAnc = collectAncestors(target, peopleMap);

  let best: {
    up: number;
    down: number;
    aPath: AncestorPath;
    bPath: AncestorPath;
  } | null = null;

  for (const [ancId, aPath] of focusAnc.entries()) {
    const bPath = targetAnc.get(ancId);
    if (!bPath) continue;
    const dist = aPath.steps + bPath.steps;
    if (
      !best ||
      dist < best.up + best.down ||
      (dist === best.up + best.down &&
        aPath.firstStepSide === "paternal" &&
        best.aPath.firstStepSide !== "paternal")
    ) {
      best = { up: aPath.steps, down: bPath.steps, aPath, bPath };
    }
  }

  if (!best) return null;

  const { up, down, aPath, bPath } = best;
  const side = aPath.firstStepSide;
  const isMale = target.gender === "M";

  // 1. Trực hệ đi lên (Bố/Mẹ, Ông/Bà, Cụ, Kỵ)
  if (down === 0) {
    if (up === 1) return isMale ? "Bố" : "Mẹ";
    if (up === 2) {
      if (side === "paternal") return isMale ? "Ông nội" : "Bà nội";
      return isMale ? "Ông ngoại" : "Bà ngoại";
    }
    if (up === 3) {
      if (side === "paternal") return isMale ? "Cụ ông nội" : "Cụ bà nội";
      return isMale ? "Cụ ông ngoại" : "Cụ bà ngoại";
    }
    if (up === 4) return isMale ? "Kỵ ông" : "Kỵ bà";
    return `Tổ trên ${up} đời`;
  }

  // 2. Trực hệ đi xuống (Con, Cháu nội/ngoại, Chắt, Chút)
  if (up === 0) {
    if (down === 1) return isMale ? "Con trai" : "Con gái";
    if (down === 2) {
      const childOfFocus = bPath.childUnderAncestorId
        ? peopleMap.get(bPath.childUnderAncestorId)
        : null;
      if (childOfFocus?.gender === "M") return "Cháu nội";
      if (childOfFocus?.gender === "F") return "Cháu ngoại";
      return isMale ? "Cháu trai" : "Cháu gái";
    }
    if (down === 3) return isMale ? "Chắt trai" : "Chắt gái";
    if (down === 4) return "Chút";
    return "Chít";
  }

  // 3. Anh / Chị / Em ruột
  if (up === 1 && down === 1) {
    const isOlder = compareRank(target, focus) < 0;
    if (isOlder) return isMale ? "Anh trai" : "Chị gái";
    return isMale ? "Em trai" : "Em gái";
  }

  // 4. Bác / Chú / O / Cậu / Dì (chuẩn Hà Tĩnh)
  if (up === 2 && down === 1) {
    const parentOfFocus = aPath.childUnderAncestorId
      ? peopleMap.get(aPath.childUnderAncestorId)
      : null;

    if (side === "paternal") {
      if (!isMale) return "O"; // Chị gái và em gái của bố đều gọi là O
      const isOlder = parentOfFocus ? compareRank(target, parentOfFocus) < 0 : false;
      return isOlder ? "Bác" : "Chú";
    }

    // Bên ngoại (anh/chị/em của mẹ)
    return isMale ? "Cậu" : "Dì";
  }

  // 5. Ông bác / Ông chú / Bà o / Ông cậu / Bà dì (anh chị em của ông bà)
  if (up === 3 && down === 1) {
    const grandParent = aPath.childUnderAncestorId
      ? peopleMap.get(aPath.childUnderAncestorId)
      : null;
    const isOlder = grandParent ? compareRank(target, grandParent) < 0 : false;
    if (grandParent?.gender === "F") {
      return isMale ? "Ông cậu" : "Bà dì";
    }
    if (!isMale) return "Bà o";
    return isOlder ? "Ông bác" : "Ông chú";
  }

  // 5b. Cụ bác / Cụ chú / Cụ o / Cụ cậu / Cụ dì (anh chị em ruột của Cụ)
  if (up === 4 && down === 1) {
    const greatGrandParent = aPath.childUnderAncestorId
      ? peopleMap.get(aPath.childUnderAncestorId)
      : null;
    const isOlder = greatGrandParent
      ? compareRank(target, greatGrandParent) < 0
      : false;
    if (greatGrandParent?.gender === "F") {
      return isMale ? "Cụ cậu" : "Cụ dì";
    }
    if (!isMale) return "Cụ o";
    return isOlder ? "Cụ bác" : "Cụ chú";
  }

  // 6. Cháu (con của anh/chị/em ruột)
  if (up === 1 && down === 2) {
    return isMale ? "Cháu trai" : "Cháu gái";
  }

  // 7. Chắt (cháu của anh/chị/em ruột)
  if (up === 1 && down === 3) {
    return isMale ? "Chắt trai" : "Chắt gái";
  }

  // 8. Họ hàng các nhánh ngang (Anh/Chị/Em họ, Bác/Chú/O/Cậu/Dì họ, Cháu...)
  const branchA = aPath.childUnderAncestorId
    ? peopleMap.get(aPath.childUnderAncestorId)
    : null;
  const branchB = bPath.childUnderAncestorId
    ? peopleMap.get(bPath.childUnderAncestorId)
    : null;
  const isOlderBranch =
    branchA && branchB ? compareRank(branchB, branchA) < 0 : compareRank(target, focus) < 0;

  const diff = up - down;
  if (diff === 0) {
    if (isOlderBranch) return isMale ? "Anh họ" : "Chị họ";
    return "Em họ";
  }
  if (diff === 1) {
    if (side === "maternal") return isMale ? "Cậu họ" : "Dì họ";
    if (!isMale) return "O họ";
    return isOlderBranch ? "Bác họ" : "Chú họ";
  }
  if (diff === -1) {
    return isMale ? "Cháu trai" : "Cháu gái";
  }
  if (diff === 2) {
    return isMale ? "Ông họ" : "Bà họ";
  }
  if (diff === -2) {
    return isMale ? "Chắt trai" : "Chắt gái";
  }
  if (diff === 3) {
    return isMale ? "Cụ ông họ" : "Cụ bà họ";
  }
  if (diff === -3) {
    return "Chút";
  }
  if (diff >= 4) {
    return isMale ? "Kỵ ông" : "Kỵ bà";
  }
  if (diff <= -4) {
    return "Chít";
  }

  return null;
}

/**
 * Ánh xạ danh xưng của vợ/chồng một người thân huyết thống (ví dụ: vợ Chú -> Thím, chồng O -> Dượng)
 */
function mapSpouseOfRelation(rel: string, spouseGender: "M" | "F"): string | null {
  switch (rel) {
    case "Con trai":
      return "Con dâu";
    case "Con gái":
      return "Con rể";
    case "Anh trai":
      return "Chị dâu";
    case "Em trai":
      return "Em dâu";
    case "Chị gái":
      return "Anh rể";
    case "Em gái":
      return "Em rể";
    case "Bác":
      return "Bác gái";
    case "Chú":
      return "Thím";
    case "O":
      return "Dượng";
    case "Cậu":
      return "Mợ";
    case "Dì":
      return "Dượng";
    case "Bác họ":
      return "Bác gái họ";
    case "Chú họ":
      return "Thím họ";
    case "O họ":
      return "Dượng họ";
    case "Cậu họ":
      return "Mợ họ";
    case "Dì họ":
      return "Dượng họ";
    case "Ông bác":
      return "Bà bác";
    case "Ông chú":
      return "Bà thím";
    case "Bà o":
      return "Ông dượng";
    case "Ông cậu":
      return "Bà mợ";
    case "Bà dì":
      return "Ông dượng";
    case "Cụ bác":
      return "Cụ bác gái";
    case "Cụ chú":
      return "Cụ thím";
    case "Cụ o":
      return "Cụ dượng";
    case "Cụ cậu":
      return "Cụ mợ";
    case "Cụ dì":
      return "Cụ dượng";
    case "Ông họ":
      return "Bà họ";
    case "Bà họ":
      return "Ông họ";
    case "Cụ ông họ":
      return "Cụ bà họ";
    case "Cụ bà họ":
      return "Cụ ông họ";
    case "Kỵ ông":
      return "Kỵ bà";
    case "Kỵ bà":
      return "Kỵ ông";
    case "Anh họ":
      return "Chị dâu họ";
    case "Chị họ":
      return "Anh rể họ";
    case "Em họ":
      return spouseGender === "M" ? "Em rể họ" : "Em dâu họ";
    case "Cháu nội":
    case "Cháu ngoại":
    case "Cháu trai":
    case "Cháu gái":
      return spouseGender === "M" ? "Cháu rể" : "Cháu dâu";
    case "Chắt trai":
    case "Chắt gái":
      return spouseGender === "M" ? "Chắt rể" : "Chắt dâu";
    default:
      return null;
  }
}

/**
 * Ánh xạ danh xưng qua vợ/chồng của `focus` (ví dụ: bố của chồng -> Bố chồng, em của chồng -> Em chồng)
 */
function mapViaFocusSpouse(rel: string, focusSpouseGender: "M" | "F"): string {
  const side = focusSpouseGender === "M" ? "chồng" : "vợ";
  switch (rel) {
    case "Bố":
      return `Bố ${side}`;
    case "Mẹ":
      return `Mẹ ${side}`;
    case "Ông nội":
    case "Bà nội":
    case "Ông ngoại":
    case "Bà ngoại":
      return `${rel} ${side}`;
    case "Anh trai":
      return `Anh ${side}`;
    case "Chị gái":
      return `Chị ${side}`;
    case "Em trai":
    case "Em gái":
      return `Em ${side}`;
    default:
      return rel;
  }
}

/**
 * Tính xưng hô đầy đủ giữa `focus` (Tôi) và `target` theo chuẩn miền Trung (Hà Tĩnh).
 */
export function getRelationLabel(
  target: Person,
  focus: Person | null,
  peopleMap: Map<number, Person>,
  marriages: Marriage[]
): string {
  if (!focus) return `Đời ${target.generation}`;
  if (target.id === focus.id) return "Tôi";

  const directMarriage = marriages.find(
    (m) =>
      (m.husband_id === focus.id && m.wife_id === target.id) ||
      (m.wife_id === focus.id && m.husband_id === target.id)
  );
  if (directMarriage) {
    if (directMarriage.status === "divorced") {
      return target.gender === "M" ? "Chồng cũ" : "Vợ cũ";
    }
    return target.gender === "M" ? "Chồng" : "Vợ";
  }

  const focusSpouseIds = getSpouseIds(focus.id, marriages);

  // 1. Quan hệ huyết thống trực tiếp giữa focus và target
  const bloodRel = getBloodRelation(focus, target, peopleMap);
  if (bloodRel) return bloodRel;

  // 2. target là vợ/chồng của một người có huyết thống với focus (dâu/rể, thím, mợ, dượng...)
  const targetSpouseIds = getSpouseIds(target.id, marriages);
  for (const spId of targetSpouseIds) {
    const sp = peopleMap.get(spId);
    if (!sp) continue;
    const relToSpouse = getBloodRelation(focus, sp, peopleMap);
    if (relToSpouse) {
      const mapped = mapSpouseOfRelation(relToSpouse, target.gender);
      if (mapped) return mapped;
    }
  }

  // 3. focus là dâu/rể: quy chiếu qua vợ/chồng của focus tới target (bố/mẹ chồng, anh/chị/em chồng, cháu...)
  for (const fSpId of focusSpouseIds) {
    const fSp = peopleMap.get(fSpId);
    if (!fSp) continue;
    const relFromSpouse = getBloodRelation(fSp, target, peopleMap);
    if (relFromSpouse) {
      return mapViaFocusSpouse(relFromSpouse, fSp.gender);
    }
  }

  // 4. Cả focus và target đều là dâu/rể (ví dụ: chị dâu nhìn em rể chồng, hoặc vợ bác nhìn thím...)
  for (const fSpId of focusSpouseIds) {
    const fSp = peopleMap.get(fSpId);
    if (!fSp) continue;
    for (const tSpId of targetSpouseIds) {
      const tSp = peopleMap.get(tSpId);
      if (!tSp) continue;
      const relBetweenSpouses = getBloodRelation(fSp, tSp, peopleMap);
      if (relBetweenSpouses) {
        const mapped = mapSpouseOfRelation(relBetweenSpouses, target.gender);
        if (mapped) return mapped;
      }
    }
  }

  return `Đời ${target.generation}`;
}
