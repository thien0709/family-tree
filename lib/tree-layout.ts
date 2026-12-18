import type { Person, Marriage } from "@/lib/turso";

export const AVATAR_SIZE = 68;
export const RADIUS = AVATAR_SIZE / 2;
export const NODE_WIDTH = 122;
export const SPOUSE_GAP = 128;
export const SIBLING_GAP = 32;
export const LEVEL_HEIGHT = 192;

export interface PositionedNode {
  person: Person;
  x: number;
  y: number;
}

export interface MarriageConnector {
  marriage: Marriage;
  x1: number;
  x2: number;
  y: number;
  midX: number;
  midY: number;
  pathD: string;
  personA: Person;
  personB: Person;
  childCount: number;
}

export interface TreeLayoutResult {
  nodes: PositionedNode[];
  branchPaths: string[];
  marriageLines: MarriageConnector[];
  width: number;
  height: number;
}

/** Tạo SVG path bo góc mềm mại từ cha/mẹ xuống từng người con */
function buildBranchPath(
  originX: number,
  originY: number,
  barY: number,
  childX: number,
  childTopY: number
): string {
  const r = 12;
  const dx = childX - originX;

  if (Math.abs(dx) < 1) {
    return `M ${originX} ${originY} L ${childX} ${childTopY}`;
  }

  const dir = dx > 0 ? 1 : -1;
  const radius = Math.min(
    r,
    Math.abs(dx) / 2,
    Math.abs(barY - originY) / 2,
    Math.abs(childTopY - barY) / 2
  );

  return [
    `M ${originX} ${originY}`,
    `L ${originX} ${barY - radius}`,
    `Q ${originX} ${barY} ${originX + dir * radius} ${barY}`,
    `L ${childX - dir * radius} ${barY}`,
    `Q ${childX} ${barY} ${childX} ${barY + radius}`,
    `L ${childX} ${childTopY}`,
  ].join(" ");
}

export function computeTreeLayout(
  people: Person[],
  marriages: Marriage[],
  peopleMap: Map<number, Person>
): TreeLayoutResult {
  const nodesList: PositionedNode[] = [];
  const pathsList: string[] = [];
  const marriagesList: MarriageConnector[] = [];
  const placed = new Set<number>();

  const hasParents = (p: Person) =>
    Boolean(
      (p.father_id && peopleMap.has(p.father_id)) ||
        (p.mother_id && peopleMap.has(p.mother_id))
    );

  const getSpouseEntries = (
    personId: number
  ): Array<{ spouse: Person; marriage: Marriage }> =>
    marriages
      .filter((m) => m.husband_id === personId || m.wife_id === personId)
      .sort((a, b) => a.marriage_order - b.marriage_order || a.id - b.id)
      .map((m) => {
        const spId = m.husband_id === personId ? m.wife_id : m.husband_id;
        const spouse = peopleMap.get(spId);
        return spouse && !placed.has(spouse.id) ? { spouse, marriage: m } : null;
      })
      .filter(
        (item): item is { spouse: Person; marriage: Marriage } => item !== null
      );

  const getChildrenOfCouple = (parentIds: number[]): Person[] => {
    const parentSet = new Set(parentIds);
    return people
      .filter(
        (p) =>
          !placed.has(p.id) &&
          ((p.father_id !== null && parentSet.has(p.father_id)) ||
            (p.mother_id !== null && parentSet.has(p.mother_id)))
      )
      .sort((a, b) => a.birth_order - b.birth_order || a.id - b.id);
  };

  const roots = people.filter((p) => {
    if (hasParents(p)) return false;

    const myMarriages = marriages.filter(
      (m) => m.husband_id === p.id || m.wife_id === p.id
    );

    const isInLawOfTreeMember = myMarriages.some((m) => {
      const spouseId = m.husband_id === p.id ? m.wife_id : m.husband_id;
      const spouse = peopleMap.get(spouseId);
      return Boolean(spouse && hasParents(spouse));
    });
    if (isInLawOfTreeMember) return false;

    const isWifeOfRoot = myMarriages.some((m) => {
      if (m.wife_id !== p.id) return false;
      const husband = peopleMap.get(m.husband_id);
      return Boolean(husband && !hasParents(husband));
    });
    if (isWifeOfRoot) return false;

    return true;
  });

  interface TreeUnit {
    person: Person;
    spouses: Array<{ spouse: Person; marriage: Marriage }>;
    children: TreeUnit[];
    coupleWidth: number;
    subtreeWidth: number;
  }

  const buildUnit = (person: Person): TreeUnit => {
    placed.add(person.id);
    const spouses = getSpouseEntries(person.id);
    spouses.forEach((s) => placed.add(s.spouse.id));

    const rawChildren = getChildrenOfCouple([
      person.id,
      ...spouses.map((s) => s.spouse.id),
    ]);

    const getSpouseVisualOrder = (child: Person): number => {
      const spIdx = spouses.findIndex(
        (s) => child.father_id === s.spouse.id || child.mother_id === s.spouse.id
      );
      if (spIdx === -1) return spouses.length >= 2 ? 0.5 : 0;
      if (spouses.length >= 2) return spIdx === 0 ? 0 : spIdx;
      return spIdx;
    };

    rawChildren.sort((a, b) => {
      const oa = getSpouseVisualOrder(a);
      const ob = getSpouseVisualOrder(b);
      if (oa !== ob) return oa - ob;
      return a.birth_order - b.birth_order || a.id - b.id;
    });

    const children = rawChildren.map((c) => buildUnit(c));
    const coupleWidth = NODE_WIDTH + spouses.length * SPOUSE_GAP;
    const childrenTotalWidth =
      children.length > 0
        ? children.reduce((sum, c) => sum + c.subtreeWidth, 0) +
          (children.length - 1) * SIBLING_GAP
        : 0;

    return {
      person,
      spouses,
      children,
      coupleWidth,
      subtreeWidth: Math.max(coupleWidth, childrenTotalWidth),
    };
  };

  const rootUnits: TreeUnit[] = [];
  for (const r of roots) {
    if (!placed.has(r.id)) {
      rootUnits.push(buildUnit(r));
    }
  }

  const layoutUnit = (unit: TreeUnit, leftX: number, depth: number): number => {
    const y = depth * LEVEL_HEIGHT + 80;
    const coupleStartX = leftX + (unit.subtreeWidth - unit.coupleWidth) / 2;

    const hasLeftSpouse = unit.spouses.length >= 2;
    const personX =
      coupleStartX + NODE_WIDTH / 2 + (hasLeftSpouse ? SPOUSE_GAP : 0);

    nodesList.push({ person: unit.person, x: personX, y });

    const spouseOriginMap = new Map<number, { x: number; y: number }>();

    unit.spouses.forEach(({ spouse: sp, marriage }, idx) => {
      const spX = hasLeftSpouse
        ? idx === 0
          ? personX - SPOUSE_GAP
          : personX + idx * SPOUSE_GAP
        : personX + (idx + 1) * SPOUSE_GAP;

      nodesList.push({ person: sp, x: spX, y });

      const coupleChildrenCount = unit.children.filter(
        (c) => c.person.father_id === sp.id || c.person.mother_id === sp.id
      ).length;

      const isStepped = hasLeftSpouse && idx >= 2;
      const arcY = y - RADIUS - 16 - (idx - 2) * 10;
      const midX = isStepped ? spX - SPOUSE_GAP / 2 : (personX + spX) / 2;
      const midY = isStepped ? arcY : y;
      const pathD = isStepped
        ? `M ${personX} ${y - RADIUS} L ${personX} ${arcY} L ${spX} ${arcY} L ${spX} ${y - RADIUS}`
        : `M ${personX} ${y} L ${spX} ${y}`;

      spouseOriginMap.set(sp.id, {
        x: isStepped ? spX : (personX + spX) / 2,
        y: isStepped ? y + RADIUS + 54 : y,
      });

      marriagesList.push({
        marriage,
        x1: personX,
        x2: spX,
        y,
        midX,
        midY,
        pathD,
        personA: unit.person,
        personB: sp,
        childCount: coupleChildrenCount,
      });
    });

    if (unit.children.length > 0) {
      const childrenTotalWidth =
        unit.children.reduce((sum, c) => sum + c.subtreeWidth, 0) +
        (unit.children.length - 1) * SIBLING_GAP;
      let childLeftX = leftX + (unit.subtreeWidth - childrenTotalWidth) / 2;

      const barY = y + LEVEL_HEIGHT - RADIUS - 32;
      const childTopY = (depth + 1) * LEVEL_HEIGHT + 80 - RADIUS - 2;

      for (const child of unit.children) {
        const cx = layoutUnit(child, childLeftX, depth + 1);
        childLeftX += child.subtreeWidth + SIBLING_GAP;

        const matchedSpouse = unit.spouses.find(
          ({ spouse: sp }) =>
            child.person.father_id === sp.id || child.person.mother_id === sp.id
        );
        const origin = matchedSpouse
          ? spouseOriginMap.get(matchedSpouse.spouse.id)
          : unit.spouses.length === 1
            ? spouseOriginMap.get(unit.spouses[0].spouse.id)
            : null;

        const originX = origin ? origin.x : personX;
        const originY = origin ? origin.y : y + RADIUS + 54;

        pathsList.push(buildBranchPath(originX, originY, barY, cx, childTopY));
      }
    }

    return personX;
  };

  let currentX = 60;
  let maxDepth = 0;
  const findDepth = (u: TreeUnit, d: number) => {
    maxDepth = Math.max(maxDepth, d);
    u.children.forEach((c) => findDepth(c, d + 1));
  };

  rootUnits.forEach((ru) => {
    findDepth(ru, 0);
    layoutUnit(ru, currentX, 0);
    currentX += ru.subtreeWidth + 80;
  });

  return {
    nodes: nodesList,
    branchPaths: pathsList,
    marriageLines: marriagesList,
    width: Math.max(currentX + 60, 680),
    height: (maxDepth + 1) * LEVEL_HEIGHT + 160,
  };
}
