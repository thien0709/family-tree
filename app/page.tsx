import { Suspense } from "react";
import { turso, type FamilyTreeMeta } from "@/lib/turso";
import { getCurrentUser } from "@/lib/auth";
import { mapMarriage, mapPerson, mapTree } from "@/lib/mappers";
import FamilyTree from "@/components/FamilyTree";
import { LoadingOverlay } from "@/components/LoadingOverlay";

const DEFAULT_TREES: FamilyTreeMeta[] = [
  { id: 1, name: "Bên Nội", slug: "ben-noi" },
  { id: 2, name: "Bên Ngoại", slug: "ben-ngoai" },
];

async function FamilyTreeLoader({
  searchParamsPromise,
}: {
  searchParamsPromise: Promise<{ tree?: string }>;
}) {
  const [currentUser, searchParams] = await Promise.all([
    getCurrentUser(),
    searchParamsPromise,
  ]);

  let trees: FamilyTreeMeta[] = DEFAULT_TREES;
  try {
    const treesRes = await turso.execute(
      "SELECT id, name, slug FROM trees ORDER BY id"
    );
    if (treesRes.rows.length > 0) {
      trees = (treesRes.rows as unknown as Record<string, unknown>[]).map(
        mapTree
      );
    }
  } catch {
    // Fallback mặc định Bên Nội / Bên Ngoại
  }

  const requestedSlug = searchParams?.tree;
  const activeTree =
    trees.find((t) => t.slug === requestedSlug) ?? trees[0] ?? DEFAULT_TREES[0];

  const [peopleRes, marriagesRes] = await Promise.all([
    turso.execute({
      sql: "SELECT * FROM people WHERE tree_id = ? AND deleted_at IS NULL ORDER BY generation, birth_order, id",
      args: [activeTree.id],
    }),
    turso.execute({
      sql: "SELECT * FROM marriages WHERE tree_id = ? ORDER BY marriage_order, id",
      args: [activeTree.id],
    }),
  ]);

  const people = (peopleRes.rows as unknown as Record<string, unknown>[]).map(
    mapPerson
  );
  const marriages = (
    marriagesRes.rows as unknown as Record<string, unknown>[]
  ).map(mapMarriage);

  return (
    <FamilyTree
      trees={trees}
      initialTreeId={activeTree.id}
      people={people}
      marriages={marriages}
      initialUser={currentUser}
    />
  );
}

export default function HomePage({
  searchParams,
}: {
  searchParams: Promise<{ tree?: string }>;
}) {
  return (
    <Suspense fallback={<LoadingOverlay label="Đang tải gia phả..." />}>
      <FamilyTreeLoader searchParamsPromise={searchParams} />
    </Suspense>
  );
}
