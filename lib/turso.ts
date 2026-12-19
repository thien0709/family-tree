import { createClient } from "@libsql/client";

export const turso = createClient({
  url: process.env.TURSO_DATABASE_URL!,
  authToken: process.env.TURSO_AUTH_TOKEN!,
});

export interface FamilyTreeMeta {
  id: number;
  name: string;
  slug: string;
}

export interface Person {
  id: number;
  tree_id: number;
  full_name: string;
  gender: "M" | "F";
  generation: number;
  birth_order: number;
  birth_year: string | null;
  birth_date: string | null;
  death_lunar: string | null;
  avatar: string | null;
  father_id: number | null;
  mother_id: number | null;
  note: string | null;
  deleted_at?: string | null;
}

export interface Marriage {
  id: number;
  tree_id: number;
  husband_id: number;
  wife_id: number;
  marriage_order: number;
  status: "married" | "divorced";
  note: string | null;
}