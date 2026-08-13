import type { Metadata } from "next";
import { CustomerDetail } from "@/features/customers/CustomerDetail";
import { RestrictedPage } from "@/components/patterns/PermissionGate";

export const metadata: Metadata = { title: "Customer" };

export default async function Page({
  params,
}: {
  params: Promise<{ customerId: string }>;
}) {
  const { customerId } = await params;
  return (
    <RestrictedPage
      capability="customer.read"
      title="Customers is restricted"
      description="Customer records are managed by the Operations Officer. Contact them if you need this record or an update to a deal."
    >
      <CustomerDetail customerId={customerId} />
    </RestrictedPage>
  );
}
