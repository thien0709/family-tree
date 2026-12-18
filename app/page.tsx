import { Suspense } from "react";
import { turso } from "@/lib/turso";
import { getCurrentUser } from "@/lib/auth";
import { mapMarriage, mapPerson } from "@/lib/mappers";
import FamilyTree from "@/components/FamilyTree";
import { LoadingOverlay } from "@/components/LoadingOverlay";

async function FamilyTreeLoader() {
  const currentUser = await getCurrentUser();

  let peopleRows: Record<string, unknown>[] = [];
  try {
    const activeRes = await turso.execute(
      "SELECT * FROM people WHERE deleted_at IS NULL ORDER BY generation, birth_order, id"
    );
    peopleRows = activeRes.rows as unknown as Record<string, unknown>[];
  } catch {
    const fallbackRes = await turso.execute(
      "SELECT * FROM people ORDER BY generation, birth_order, id"
    );
    peopleRows = fallbackRes.rows as unknown as Record<string, unknown>[];
  }

  const marriagesRes = await turso.execute(
    "SELECT * FROM marriages ORDER BY marriage_order, id"
  );

  const people = peopleRows.map(mapPerson);
  const marriages = (
    marriagesRes.rows as unknown as Record<string, unknown>[]
  ).map(mapMarriage);

  return (
    <FamilyTree
      people={people}
      marriages={marriages}
      initialUser={currentUser}
    />
  );
}

export default function HomePage() {
  return (
    <Suspense fallback={<LoadingOverlay label="Đang tải gia phả..." />}>
      <FamilyTreeLoader />
    </Suspense>
  );
}
