"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogBody,
  DialogFooter,
} from "@/components/ui/Dialog";
import { Button } from "@/components/ui/Button";
import { Input, Textarea, Field } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { useCurrentEmployee } from "@/hooks/useCurrentEmployee";
import { messageFrom } from "@/features/dashboard/CheckInWidget";

export function CustomerFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const createCustomer = useMutation(api.customers.createCustomer);
  const employees = useQuery(api.employees.list, {});
  const { employee, can } = useCurrentEmployee();

  const [name, setName] = React.useState("");
  const [type, setType] = React.useState<"lead" | "customer">("lead");
  const [industry, setIndustry] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [contactPerson, setContactPerson] = React.useState("");
  const [contactRole, setContactRole] = React.useState("");
  const [address, setAddress] = React.useState("");
  const [source, setSource] = React.useState("");
  const [ownerId, setOwnerId] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  // Owner defaults to the current user by derivation, not by an effect copying
  // the query result into state once it resolves.
  const effectiveOwner = ownerId ?? employee?._id ?? "";

  function handleOpenChange(next: boolean) {
    if (!next) {
      setName("");
      setIndustry("");
      setEmail("");
      setPhone("");
      setContactPerson("");
      setContactRole("");
      setAddress("");
      setSource("");
      setOwnerId(null);
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!name.trim()) {
      setError("Give the customer a name.");
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      await createCustomer({
        name,
        type,
        industry: industry.trim() || undefined,
        email: email.trim() || undefined,
        phone: phone.trim() || undefined,
        address: address.trim() || undefined,
        contactPerson: contactPerson.trim() || undefined,
        contactRole: contactRole.trim() || undefined,
        source: source.trim() || undefined,
        ownerId: effectiveOwner ? (effectiveOwner as Id<"employees">) : undefined,
      });
      toast.success("Customer added");
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not add the customer."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Add customer</DialogTitle>
            <DialogDescription>
              Record a client or a lead. Deals and follow-ups attach to this record.
            </DialogDescription>
          </DialogHeader>

          <DialogBody className="space-y-4">
            {error && (
              <p
                role="alert"
                className="rounded-[var(--radius-sm)] border border-bad/25 bg-bad/[0.07] px-3 py-2 text-meta text-fg"
              >
                {error}
              </p>
            )}

            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Organisation name" htmlFor="customer-name" required>
                <Input
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="e.g. Kigali Heights Management"
                  autoFocus
                  required
                />
              </Field>

              <Field label="Type" htmlFor="customer-type">
                <SimpleSelect<"lead" | "customer">
                  value={type}
                  onValueChange={setType}
                  aria-label="Type"
                  options={[
                    { value: "lead", label: "Lead" },
                    { value: "customer", label: "Customer" },
                  ]}
                />
              </Field>

              <Field label="Industry" htmlFor="customer-industry">
                <Input
                  value={industry}
                  onChange={(e) => setIndustry(e.target.value)}
                  placeholder="e.g. Commercial real estate"
                />
              </Field>

              <Field label="Source" htmlFor="customer-source">
                <Input
                  value={source}
                  onChange={(e) => setSource(e.target.value)}
                  placeholder="e.g. Tender portal, referral"
                />
              </Field>

              <Field label="Contact person" htmlFor="customer-contact">
                <Input
                  value={contactPerson}
                  onChange={(e) => setContactPerson(e.target.value)}
                  placeholder="Full name"
                />
              </Field>

              <Field label="Contact role" htmlFor="customer-role">
                <Input
                  value={contactRole}
                  onChange={(e) => setContactRole(e.target.value)}
                  placeholder="e.g. Facilities Director"
                />
              </Field>

              <Field label="Email" htmlFor="customer-email">
                <Input
                  type="email"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="contact@example.rw"
                />
              </Field>

              <Field label="Phone" htmlFor="customer-phone">
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+250…"
                />
              </Field>
            </div>

            <Field label="Address" htmlFor="customer-address">
              <Textarea
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                rows={2}
                placeholder="Physical address"
              />
            </Field>

            <Field
              label="Account owner"
              htmlFor="customer-owner"
              hint={
                can("customer.assign")
                  ? undefined
                  : "You can only assign customers to yourself."
              }
            >
              <SimpleSelect
                value={effectiveOwner}
                onValueChange={setOwnerId}
                aria-label="Account owner"
                disabled={!can("customer.assign")}
                options={(employees ?? []).map((person) => ({
                  value: person._id as string,
                  label: person.name,
                }))}
              />
            </Field>
          </DialogBody>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => handleOpenChange(false)}
              disabled={submitting}
            >
              Cancel
            </Button>
            <Button type="submit" variant="primary" loading={submitting}>
              Add customer
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
