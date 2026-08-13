import type { Metadata } from "next";
import { Suspense } from "react";
import { AnnouncementsView } from "@/features/announcements/AnnouncementsView";

export const metadata: Metadata = { title: "Announcements" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AnnouncementsView />
    </Suspense>
  );
}
