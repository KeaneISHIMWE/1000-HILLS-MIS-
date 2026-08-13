import type { Metadata } from "next";
import { Suspense } from "react";
import { SupportView } from "@/features/support/SupportView";

export const metadata: Metadata = { title: "Enquiries & Support" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <SupportView />
    </Suspense>
  );
}
