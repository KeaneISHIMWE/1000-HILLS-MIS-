import type { Metadata } from "next";
import { Suspense } from "react";
import { AdminView } from "@/features/admin/AdminView";

export const metadata: Metadata = { title: "Administration" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <AdminView />
    </Suspense>
  );
}
