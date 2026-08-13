import type { Metadata } from "next";
import { Suspense } from "react";
import { CustomersView } from "@/features/customers/CustomersView";
import { RestrictedPage } from "@/components/patterns/PermissionGate";

export const metadata: Metadata = { title: "Customers" };

export default function Page() {
  return (
    <Suspense fallback={null}>
      {/* Customers is an Operations-only module. */}
      <RestrictedPage
        capability="customer.read"
        title="Customers is restricted"
        description="The customer and deal pipeline is managed by the Operations Officer. Contact them if you need a customer record or an update to a deal."
      >
        <CustomersView />
      </RestrictedPage>
    </Suspense>
  );
}
