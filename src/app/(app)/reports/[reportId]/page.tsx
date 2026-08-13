import type { Metadata } from "next";
import { ReportDetail } from "@/features/reports/ReportDetail";

export const metadata: Metadata = { title: "Report" };

export default async function ReportDetailPage({
  params,
}: {
  params: Promise<{ reportId: string }>;
}) {
  const { reportId } = await params;
  return <ReportDetail reportId={reportId} />;
}
