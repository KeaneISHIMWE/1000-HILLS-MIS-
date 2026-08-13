import type { Metadata } from "next";
import { ReportForm } from "@/features/reports/ReportForm";

export const metadata: Metadata = { title: "Submit report" };

export default function NewReportPage() {
  return <ReportForm />;
}
