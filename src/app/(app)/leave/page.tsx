import type { Metadata } from "next";
import { Suspense } from "react";
import { LeaveView } from "@/features/leave/LeaveView";

export const metadata: Metadata = { title: "Leave & Remote Work" };

export default function LeavePage() {
  return (
    <Suspense fallback={null}>
      <LeaveView />
    </Suspense>
  );
}
