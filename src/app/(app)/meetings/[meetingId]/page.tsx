import type { Metadata } from "next";
import { MeetingDetail } from "@/features/meetings/MeetingDetail";

export const metadata: Metadata = { title: "Meeting" };

export default async function Page({
  params,
}: {
  params: Promise<{ meetingId: string }>;
}) {
  const { meetingId } = await params;
  return <MeetingDetail meetingId={meetingId} />;
}
