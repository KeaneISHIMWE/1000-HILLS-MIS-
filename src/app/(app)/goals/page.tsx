import type { Metadata } from "next";
import { Suspense } from "react";
import { GoalsView } from "@/features/goals/GoalsView";

export const metadata: Metadata = { title: "Goals" };

export default function GoalsPage() {
  return (
    <Suspense fallback={null}>
      <GoalsView />
    </Suspense>
  );
}
