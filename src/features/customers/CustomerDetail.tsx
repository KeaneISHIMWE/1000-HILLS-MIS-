"use client";

import * as React from "react";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  Building2,
  Mail,
  Phone,
  Globe,
  MapPin,
  Plus,
  Send,
  CheckCircle2,
  Bell,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatCurrency, formatDate, formatAgo } from "@/lib/format";
import { PageHeader } from "@/components/shell/Topbar";
import { Card, CardHeader, CardTitle, CardContent } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { Input, Textarea } from "@/components/ui/Input";
import { SimpleSelect } from "@/components/ui/Select";
import { Badge } from "@/components/ui/Badge";
import { Avatar } from "@/components/ui/Avatar";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/Tabs";
import { ProgressBar } from "@/components/ui/Progress";
import { Skeleton, EmptyState, Separator } from "@/components/ui/Feedback";
import { StatItem } from "@/components/patterns/StatCard";
import { DealStageBadge } from "@/components/patterns/StatusBadge";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { useNow } from "@/hooks/useNow";
import {
  CUSTOMER_NOTE_KINDS,
  DEAL_STAGES,
  DEAL_STAGE_META,
  type CustomerNoteKind,
  type DealStage,
} from "@convex/lib/domain";

const NOTE_KIND_LABELS: Record<CustomerNoteKind, string> = {
  note: "Note",
  call: "Call",
  meeting: "Meeting",
  site_visit: "Site visit",
};

export function CustomerDetail({ customerId }: { customerId: string }) {
  const customer = useQuery(api.customers.get, {
    customerId: customerId as Id<"customers">,
  });
  const addNote = useMutation(api.customers.addNote);
  const addDeal = useMutation(api.customers.createDeal);
  const setStage = useMutation(api.customers.setDealStage);
  const completeFollowUp = useMutation(api.customers.completeFollowUp);

  const [note, setNote] = React.useState("");
  const [noteKind, setNoteKind] = React.useState<CustomerNoteKind>("note");
  const [posting, setPosting] = React.useState(false);

  const [dealTitle, setDealTitle] = React.useState("");
  const [dealValue, setDealValue] = React.useState("");
  const [addingDeal, setAddingDeal] = React.useState(false);
  const now = useNow();

  if (customer === undefined) {
    return (
      <div className="space-y-5">
        <Skeleton className="h-9 w-72" />
        <div className="grid gap-4 lg:grid-cols-3">
          <Skeleton className="h-96 lg:col-span-2" />
          <Skeleton className="h-64" />
        </div>
      </div>
    );
  }

  if (customer === null) {
    return (
      <EmptyState
        icon={<Building2 />}
        title="Customer not found"
        description="It may have been archived, or you may not have access."
        action={{ label: "Back to customers", href: "/customers" }}
      />
    );
  }

  async function postNote(event: React.FormEvent) {
    event.preventDefault();
    if (!note.trim()) return;
    setPosting(true);
    try {
      await addNote({
        customerId: customer!._id,
        kind: noteKind,
        body: note,
      });
      setNote("");
      toast.success("Note added");
    } catch (error) {
      toast.error(messageFrom(error, "Could not add the note."));
    } finally {
      setPosting(false);
    }
  }

  async function createDeal(event: React.FormEvent) {
    event.preventDefault();
    if (!dealTitle.trim()) return;
    setAddingDeal(true);
    try {
      await addDeal({
        customerId: customer!._id,
        title: dealTitle,
        value: Number(dealValue) || 0,
        stage: "qualification",
      });
      setDealTitle("");
      setDealValue("");
      toast.success("Deal created");
    } catch (error) {
      toast.error(messageFrom(error, "Could not create the deal."));
    } finally {
      setAddingDeal(false);
    }
  }

  const openDeals = customer.deals.filter(
    (deal) => deal.stage !== "won" && deal.stage !== "lost",
  );
  const pipelineValue = openDeals.reduce((sum, deal) => sum + deal.value, 0);
  const wonValue = customer.deals
    .filter((deal) => deal.stage === "won")
    .reduce((sum, deal) => sum + deal.value, 0);

  return (
    <div className="space-y-5">
      <PageHeader
        title={customer.name}
        breadcrumb={[
          { label: "Customers", href: "/customers" },
          { label: customer.name },
        ]}
        actions={
          <Badge tone={customer.type === "lead" ? "wait" : "good"} size="md">
            {customer.type === "lead" ? "Lead" : "Customer"}
          </Badge>
        }
      />

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          <Tabs defaultValue="deals">
            <TabsList>
              <TabsTrigger value="deals">Deals ({customer.deals.length})</TabsTrigger>
              <TabsTrigger value="activity">
                Activity ({customer.notes.length})
              </TabsTrigger>
              <TabsTrigger value="followups">
                Follow-ups ({customer.followUps.filter((f) => !f.completedAt).length})
              </TabsTrigger>
            </TabsList>

            <TabsContent value="deals" className="space-y-3 pt-4">
              {customer.canEdit && (
                <Card>
                  <CardContent className="pt-4">
                    <form onSubmit={createDeal} className="flex flex-col gap-2 sm:flex-row">
                      <Input
                        value={dealTitle}
                        onChange={(e) => setDealTitle(e.target.value)}
                        placeholder="New deal title…"
                        className="flex-1"
                        aria-label="Deal title"
                      />
                      <Input
                        type="number"
                        value={dealValue}
                        onChange={(e) => setDealValue(e.target.value)}
                        placeholder="Value (RWF)"
                        className="sm:w-40"
                        aria-label="Deal value"
                      />
                      <Button
                        type="submit"
                        variant="secondary"
                        icon={<Plus />}
                        loading={addingDeal}
                        disabled={!dealTitle.trim()}
                      >
                        Add
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              )}

              {customer.deals.length === 0 ? (
                <Card>
                  <EmptyState
                    icon={<Building2 />}
                    title="No deals yet"
                    description="Add a deal to start tracking value against this customer."
                    size="sm"
                  />
                </Card>
              ) : (
                customer.deals.map((deal) => (
                  <Card key={deal._id}>
                    <CardContent className="flex flex-col gap-3 pt-4 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0">
                        <p className="text-body text-fg">{deal.title}</p>
                        <div className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-meta text-fg-subtle">
                          <span className="font-medium tabular text-fg">
                            {formatCurrency(deal.value)}
                          </span>
                          <span>{deal.probability}% probability</span>
                          {deal.expectedCloseDate && (
                            <span>
                              Expected {formatDate(deal.expectedCloseDate)}
                            </span>
                          )}
                        </div>
                        {deal.lostReason && (
                          <p className="mt-1.5 text-meta text-bad">
                            Lost: {deal.lostReason}
                          </p>
                        )}
                      </div>

                      {customer.canEdit ? (
                        <SimpleSelect<DealStage>
                          size="sm"
                          className="w-auto min-w-[9rem] shrink-0"
                          aria-label="Deal stage"
                          value={deal.stage}
                          onValueChange={async (stage) => {
                            try {
                              await setStage({
                                dealId: deal._id,
                                stage,
                                lostReason:
                                  stage === "lost"
                                    ? "Marked lost from the customer page"
                                    : undefined,
                              });
                            } catch (error) {
                              toast.error(
                                messageFrom(error, "Could not update the deal."),
                              );
                            }
                          }}
                          options={DEAL_STAGES.map((stage) => ({
                            value: stage,
                            label: DEAL_STAGE_META[stage].label,
                          }))}
                        />
                      ) : (
                        <DealStageBadge stage={deal.stage} size="md" />
                      )}
                    </CardContent>
                  </Card>
                ))
              )}
            </TabsContent>

            <TabsContent value="activity" className="pt-4">
              <Card>
                <CardContent className="space-y-4 pt-4">
                  {customer.canEdit && (
                    <>
                      <form onSubmit={postNote} className="space-y-2">
                        <div className="flex gap-2">
                          <SimpleSelect<CustomerNoteKind>
                            size="sm"
                            className="w-auto min-w-[8rem]"
                            aria-label="Activity type"
                            value={noteKind}
                            onValueChange={setNoteKind}
                            options={CUSTOMER_NOTE_KINDS.map((kind) => ({
                              value: kind,
                              label: NOTE_KIND_LABELS[kind],
                            }))}
                          />
                        </div>
                        <Textarea
                          value={note}
                          onChange={(e) => setNote(e.target.value)}
                          rows={3}
                          placeholder="What happened? Keep the record for whoever picks this up next."
                          aria-label="Activity note"
                        />
                        <div className="flex justify-end">
                          <Button
                            type="submit"
                            variant="primary"
                            size="sm"
                            icon={<Send />}
                            loading={posting}
                            disabled={!note.trim()}
                          >
                            Log activity
                          </Button>
                        </div>
                      </form>
                      <Separator />
                    </>
                  )}

                  {customer.notes.length === 0 ? (
                    <p className="py-6 text-center text-meta text-fg-subtle">
                      No activity logged yet.
                    </p>
                  ) : (
                    <ul className="space-y-4">
                      {customer.notes.map((entry) => (
                        <li key={entry._id} className="flex gap-3">
                          <Avatar
                            name={entry.author?.name ?? "Unknown"}
                            src={entry.author?.avatarUrl}
                            size="sm"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-baseline gap-2">
                              <span className="text-meta font-medium text-fg">
                                {entry.author?.name ?? "Unknown"}
                              </span>
                              <Badge tone="idle" size="sm">
                                {NOTE_KIND_LABELS[entry.kind as CustomerNoteKind]}
                              </Badge>
                              <time className="text-eyebrow text-fg-subtle">
                                {formatAgo(entry.occurredAt ?? entry._creationTime)}
                              </time>
                            </div>
                            <p className="mt-1 whitespace-pre-wrap text-meta leading-relaxed text-fg-muted">
                              {entry.body}
                            </p>
                          </div>
                        </li>
                      ))}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </TabsContent>

            <TabsContent value="followups" className="pt-4">
              <Card>
                <CardContent className="pt-4">
                  {customer.followUps.length === 0 ? (
                    <EmptyState
                      icon={<Bell />}
                      title="No follow-ups scheduled"
                      description="Follow-ups keep a customer from going quiet by accident."
                      size="sm"
                    />
                  ) : (
                    <ul className="divide-y divide-line-subtle">
                      {customer.followUps.map((followUp) => {
                        const overdue =
                          !followUp.completedAt && followUp.dueDate < now;
                        return (
                          <li
                            key={followUp._id}
                            className="flex items-start gap-3 py-3"
                          >
                            <div className="min-w-0 flex-1">
                              <p
                                className={cn(
                                  "text-meta",
                                  followUp.completedAt
                                    ? "text-fg-subtle line-through"
                                    : "text-fg",
                                )}
                              >
                                {followUp.note}
                              </p>
                              <p
                                className={cn(
                                  "mt-0.5 text-eyebrow",
                                  overdue ? "text-bad" : "text-fg-subtle",
                                )}
                              >
                                Due {formatDate(followUp.dueDate)}
                                {followUp.assignee
                                  ? ` · ${followUp.assignee.name}`
                                  : ""}
                              </p>
                            </div>
                            {!followUp.completedAt && customer.canEdit && (
                              <Button
                                variant="ghost"
                                size="sm"
                                icon={<CheckCircle2 />}
                                onClick={() =>
                                  void completeFollowUp({ followUpId: followUp._id })
                                }
                              >
                                Done
                              </Button>
                            )}
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </CardContent>
              </Card>
            </TabsContent>
          </Tabs>
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Account</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <dl className="space-y-4">
                <StatItem label="Industry" value={customer.industry ?? "—"} />
                <StatItem
                  label="Contact"
                  value={
                    customer.contactPerson
                      ? `${customer.contactPerson}${customer.contactRole ? ` · ${customer.contactRole}` : ""}`
                      : "—"
                  }
                />
                <StatItem
                  label="Owner"
                  value={customer.owner?.name ?? "Unassigned"}
                />
                <StatItem label="Source" value={customer.source ?? "—"} />
                <div>
                  <dt className="text-eyebrow uppercase text-fg-subtle">
                    Health score
                  </dt>
                  <dd className="mt-1.5">
                    <ProgressBar
                      value={customer.healthScore ?? 0}
                      showValue
                      tone={
                        (customer.healthScore ?? 0) >= 70
                          ? "good"
                          : (customer.healthScore ?? 0) >= 45
                            ? "brand"
                            : "bad"
                      }
                    />
                  </dd>
                </div>
              </dl>

              <Separator className="my-4" />

              <ul className="space-y-2.5">
                {customer.email && (
                  <ContactRow icon={<Mail />} href={`mailto:${customer.email}`}>
                    {customer.email}
                  </ContactRow>
                )}
                {customer.phone && (
                  <ContactRow icon={<Phone />} href={`tel:${customer.phone}`}>
                    {customer.phone}
                  </ContactRow>
                )}
                {customer.website && (
                  <ContactRow icon={<Globe />} href={customer.website}>
                    {customer.website}
                  </ContactRow>
                )}
                {customer.address && (
                  <ContactRow icon={<MapPin />}>{customer.address}</ContactRow>
                )}
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Value</CardTitle>
            </CardHeader>
            <CardContent className="pt-0">
              <dl className="space-y-4">
                <StatItem
                  label="Open pipeline"
                  value={formatCurrency(pipelineValue)}
                  tone="active"
                />
                <StatItem
                  label="Won to date"
                  value={formatCurrency(wonValue)}
                  tone="good"
                />
                <StatItem label="Open deals" value={openDeals.length} />
                <StatItem label="Total deals" value={customer.deals.length} />
              </dl>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

function ContactRow({
  icon,
  href,
  children,
}: {
  icon: React.ReactNode;
  href?: string;
  children: React.ReactNode;
}) {
  const content = (
    <>
      <span className="shrink-0 text-fg-subtle [&_svg]:size-3.5" aria-hidden>
        {icon}
      </span>
      <span className="min-w-0 flex-1 truncate">{children}</span>
    </>
  );

  return (
    <li>
      {href ? (
        <a
          href={href}
          target={href.startsWith("http") ? "_blank" : undefined}
          rel="noreferrer"
          className="flex items-center gap-2.5 text-meta text-fg-muted transition-colors hover:text-brand-400"
        >
          {content}
        </a>
      ) : (
        <span className="flex items-center gap-2.5 text-meta text-fg-muted">
          {content}
        </span>
      )}
    </li>
  );
}
