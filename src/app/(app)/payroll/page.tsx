import type { Metadata } from "next";
import { Suspense } from "react";
import { PayrollView } from "@/features/payroll/PayrollView";
import { RestrictedPage } from "@/components/patterns/PermissionGate";

export const metadata: Metadata = { title: "Payroll" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      {/*
        Payroll reaches two portals only — the Finance Officer and Operations.
        The nav entry is already hidden from everyone else; this explains the
        refusal to anyone arriving from a bookmark or a shared link.
      */}
      <RestrictedPage
        capability="payroll.read.all"
        title="Payroll is restricted"
        description="Payroll is handled by the Finance Officer. Contact them, or the Operations Officer, if you need a payslip or a figure from a payroll run."
      >
        <PayrollView />
      </RestrictedPage>
    </Suspense>
  );
}
