import type { Metadata } from "next";
import { AttendanceView } from "@/features/attendance/AttendanceView";

export const metadata: Metadata = { title: "Attendance" };

export default function AttendancePage() {
  return <AttendanceView />;
}
