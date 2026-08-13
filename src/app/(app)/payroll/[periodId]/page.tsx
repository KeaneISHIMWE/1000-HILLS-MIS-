import type { Metadata } from "next";
import { PayrollPeriodDetail } from "@/features/payroll/PayrollPeriodDetail";
import { RestrictedPage } from "@/components/patterns/PermissionGate";

export const metadata: Metadata = { title: "Payroll period" };

export default async function Page({
  params,
}: {
  params: Promise<{ periodId: string }>;
}) {
  const { periodId } = await params;
  return (
    <RestrictedPage
      capability="payroll.read.all"
      title="Payroll is restricted"
      description="Payroll runs are handled by the Finance Officer. Contact them, or the Operations Officer, if you need a figure from this period."
    >
      <PayrollPeriodDetail periodId={periodId} />
    </RestrictedPage>
  );
}
