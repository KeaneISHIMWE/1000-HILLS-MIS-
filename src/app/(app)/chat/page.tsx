import type { Metadata } from "next";
import { Suspense } from "react";
import { ChatView } from "@/features/chat/ChatView";

export const metadata: Metadata = { title: "Chat" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ChatView />
    </Suspense>
  );
}
