import type { Metadata } from "next";
import { Suspense } from "react";
import { MeetingsView } from "@/features/meetings/MeetingsView";

export const metadata: Metadata = { title: "Meetings" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MeetingsView />
    </Suspense>
  );
}
