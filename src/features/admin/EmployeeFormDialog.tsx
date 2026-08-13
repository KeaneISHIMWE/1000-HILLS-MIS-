"use client";

import * as React from "react";
import { useMutation, useQuery } from "convex/react";
import { toast } from "sonner";
import { format } from "date-fns";
import { Info } from "lucide-react";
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
import { Input, Field } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { ROLES, ROLE_LABELS, type Role } from "@convex/lib/permissions";
import {
  BUSINESS_EMAIL_DOMAIN,
  isBusinessEmail,
  suggestBusinessEmail,
} from "@convex/lib/email";
import {
  EMPLOYMENT_TYPES,
  EMPLOYMENT_TYPE_LABELS,
  type EmploymentType,
} from "@convex/lib/domain";

export function EmployeeFormDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const createEmployee = useMutation(api.admin.createEmployee);
  const departments = useQuery(api.employees.departments);
  const employees = useQuery(api.employees.list, {});

  const [firstName, setFirstName] = React.useState("");
  const [lastName, setLastName] = React.useState("");
  const [email, setEmail] = React.useState("");
  const [jobTitle, setJobTitle] = React.useState("");
  const [role, setRole] = React.useState<Role>("employee");
  const [employmentType, setEmploymentType] =
    React.useState<EmploymentType>("full_time");
  const [departmentId, setDepartmentId] = React.useState("");
  const [managerId, setManagerId] = React.useState("");
  const [phone, setPhone] = React.useState("");
  const [hireDate, setHireDate] = React.useState(() =>
    format(new Date(), "yyyy-MM-dd"),
  );
  const [emailEdited, setEmailEdited] = React.useState(false);
  const [submitting, setSubmitting] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);

  /*
   * The business address is proposed as the names are typed, and stops being
   * proposed the moment somebody edits it. Derived during render from the names
   * rather than synchronised in an effect, so there is one source of truth.
   */
  const suggested = suggestBusinessEmail(firstName, lastName);
  const effectiveEmail = emailEdited ? email : suggested;

  function handleOpenChange(next: boolean) {
    // Resetting on close belongs in the event, not an effect.
    if (!next) {
      setFirstName("");
      setLastName("");
      setEmail("");
      setEmailEdited(false);
      setJobTitle("");
      setRole("employee");
      setPhone("");
      setError(null);
    }
    onOpenChange(next);
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();

    if (!isBusinessEmail(effectiveEmail)) {
      setError(
        `Register the employee on their business email at @${BUSINESS_EMAIL_DOMAIN}.`,
      );
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const result = await createEmployee({
        firstName,
        lastName,
        email: effectiveEmail,
        jobTitle,
        role,
        employmentType,
        departmentId: departmentId
          ? (departmentId as Id<"departments">)
          : undefined,
        managerId: managerId ? (managerId as Id<"employees">) : undefined,
        phone: phone.trim() || undefined,
        hireDate: new Date(`${hireDate}T09:00:00`).getTime(),
      });

      toast.success(
        result.welcomeEmailQueued
          ? `${firstName} ${lastName} added as ${result.employeeCode} — welcome email sent to ${result.email}`
          : `${firstName} ${lastName} added as ${result.employeeCode}`,
      );
      handleOpenChange(false);
    } catch (caught) {
      setError(messageFrom(caught, "Could not add the employee."));
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="lg">
        <form onSubmit={handleSubmit}>
          <DialogHeader>
            <DialogTitle>Add an employee</DialogTitle>
            <DialogDescription>
              Creates the employee record. They can then be issued sign-in
              credentials.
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
              <Field label="First name" htmlFor="emp-first" required>
                <Input
                  value={firstName}
                  onChange={(e) => setFirstName(e.target.value)}
                  autoFocus
                  required
                />
              </Field>
              <Field label="Last name" htmlFor="emp-last" required>
                <Input
                  value={lastName}
                  onChange={(e) => setLastName(e.target.value)}
                  required
                />
              </Field>

              <Field
                label="Business email"
                htmlFor="emp-email"
                required
                className="sm:col-span-2"
                hint={`Must be at @${BUSINESS_EMAIL_DOMAIN}. This is their sign-in address, and where the system emails them — invitations, mail and everything else.`}
                error={
                  effectiveEmail && !isBusinessEmail(effectiveEmail)
                    ? `Not a business address at @${BUSINESS_EMAIL_DOMAIN}.`
                    : undefined
                }
              >
                <Input
                  type="email"
                  value={effectiveEmail}
                  onChange={(e) => {
                    setEmailEdited(true);
                    setEmail(e.target.value);
                  }}
                  placeholder={`firstname.lastname@${BUSINESS_EMAIL_DOMAIN}`}
                  required
                />
              </Field>

              <Field label="Job title" htmlFor="emp-title" required>
                <Input
                  value={jobTitle}
                  onChange={(e) => setJobTitle(e.target.value)}
                  placeholder="e.g. Solar PV Designer"
                  required
                />
              </Field>

              <Field label="Phone" htmlFor="emp-phone">
                <Input
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="+250…"
                />
              </Field>

              <Field label="Department" htmlFor="emp-department">
                <SimpleSelect
                  value={departmentId}
                  onValueChange={setDepartmentId}
                  aria-label="Department"
                  placeholder="Select…"
                  options={(departments ?? []).map((department) => ({
                    value: department._id as string,
                    label: department.name,
                  }))}
                />
              </Field>

              <Field
                label="Reports to"
                htmlFor="emp-manager"
                hint="Determines whose team views include them."
              >
                <SimpleSelect
                  value={managerId}
                  onValueChange={setManagerId}
                  aria-label="Manager"
                  placeholder="Select…"
                  options={(employees ?? []).map((person) => ({
                    value: person._id as string,
                    label: person.name,
                  }))}
                />
              </Field>

              <Field label="Role" htmlFor="emp-role" required>
                <SimpleSelect<Role>
                  value={role}
                  onValueChange={setRole}
                  aria-label="Role"
                  options={ROLES.map((r) => ({
                    value: r,
                    label: ROLE_LABELS[r],
                  }))}
                />
              </Field>

              <Field label="Employment type" htmlFor="emp-type" required>
                <SimpleSelect<EmploymentType>
                  value={employmentType}
                  onValueChange={setEmploymentType}
                  aria-label="Employment type"
                  options={EMPLOYMENT_TYPES.map((type) => ({
                    value: type,
                    label: EMPLOYMENT_TYPE_LABELS[type],
                  }))}
                />
              </Field>

              <Field label="Start date" htmlFor="emp-hire" required>
                <Input
                  type="date"
                  value={hireDate}
                  onChange={(e) => setHireDate(e.target.value)}
                  required
                />
              </Field>
            </div>

            <p className="flex items-start gap-2 rounded-[var(--radius-sm)] border border-line-subtle bg-inset px-3 py-2.5 text-meta leading-relaxed text-fg-subtle">
              <Info className="mt-0.5 size-3.5 shrink-0" />
              Creating this record allows an account to be issued for this
              business email, and sends a welcome message to it through Dime
              Mail. Nobody can sign up without an employee record existing first,
              and everyone already on the system is told that this person joined.
            </p>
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
              Add employee
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
