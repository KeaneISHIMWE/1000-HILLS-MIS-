import type { Metadata } from "next";
import { TicketDetail } from "@/features/support/TicketDetail";

export const metadata: Metadata = { title: "Ticket" };

export default async function Page({
  params,
}: {
  params: Promise<{ ticketId: string }>;
}) {
  const { ticketId } = await params;
  return <TicketDetail ticketId={ticketId} />;
}
