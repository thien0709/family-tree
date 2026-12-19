import type { FamilyTreeMeta, Person, Marriage } from "@/lib/turso";

export function mapTree(r: Record<string, unknown>): FamilyTreeMeta {
  return {
    id: Number(r.id),
    name: String(r.name),
    slug: String(r.slug),
  };
}

export function mapPerson(r: Record<string, unknown>): Person {
  return {
    id: Number(r.id),
    tree_id: Number(r.tree_id ?? 1),
    full_name: String(r.full_name),
    gender: (r.gender === "F" ? "F" : "M") as "M" | "F",
    generation: Number(r.generation),
    birth_order: Number(r.birth_order ?? 1),
    birth_year: r.birth_year ? String(r.birth_year) : null,
    birth_date: r.birth_date ? String(r.birth_date) : null,
    death_lunar: r.death_lunar ? String(r.death_lunar) : null,
    avatar: r.avatar ? String(r.avatar) : null,
    father_id:
      r.father_id !== null && r.father_id !== undefined
        ? Number(r.father_id)
        : null,
    mother_id:
      r.mother_id !== null && r.mother_id !== undefined
        ? Number(r.mother_id)
        : null,
    note: r.note ? String(r.note) : null,
    deleted_at: r.deleted_at ? String(r.deleted_at) : null,
  };
}

export function mapMarriage(r: Record<string, unknown>): Marriage {
  return {
    id: Number(r.id),
    tree_id: Number(r.tree_id ?? 1),
    husband_id: Number(r.husband_id),
    wife_id: Number(r.wife_id),
    marriage_order: Number(r.marriage_order ?? 1),
    status: r.status === "divorced" ? "divorced" : "married",
    note: r.note ? String(r.note) : null,
  };
}

export function extractBirthYear(
  birthDate: string | null,
  birthYear: string | null
): string | null {
  if (birthYear && birthYear.trim()) return birthYear.trim();
  if (!birthDate) return null;
  const match = birthDate.match(/\b(1[0-9]{3}|20[0-9]{2})\b/);
  return match ? match[1] : null;
}
