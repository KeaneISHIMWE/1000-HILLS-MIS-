import type { Metadata } from "next";
import { Suspense } from "react";
import { MailView } from "@/features/mail/MailView";

export const metadata: Metadata = { title: "Mail" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <MailView />
    </Suspense>
  );
}
