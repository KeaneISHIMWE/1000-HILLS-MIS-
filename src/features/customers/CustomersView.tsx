"use client";

import * as React from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useQuery, useMutation } from "convex/react";
import { toast } from "sonner";
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  useDroppable,
  useDraggable,
  closestCorners,
  type DragEndEvent,
  type DragStartEvent,
} from "@dnd-kit/core";
import { CSS } from "@dnd-kit/utilities";
import {
  Building2,
  Plus,
  Table2,
  Columns3,
  TrendingUp,
  Handshake,
  GripVertical,
} from "lucide-react";
import { api } from "@convex/_generated/api";
import type { Doc, Id } from "@convex/_generated/dataModel";
import { cn } from "@/lib/cn";
import { formatCurrency, formatDate } from "@/lib/format";
import { toneBg } from "@/lib/tone";
import { PageHeader } from "@/components/shell/Topbar";
import { Card } from "@/components/ui/Card";
import { Button } from "@/components/ui/Button";
import { SegmentedControl } from "@/components/ui/Tabs";
import { SimpleSelect } from "@/components/ui/Select";
import { DataTable, type Column } from "@/components/ui/DataTable";
import { Avatar } from "@/components/ui/Avatar";
import { Badge } from "@/components/ui/Badge";
import { ProgressBar } from "@/components/ui/Progress";
import { Skeleton, EmptyState } from "@/components/ui/Feedback";
import { StatCard } from "@/components/patterns/StatCard";
import { PermissionGate } from "@/components/patterns/PermissionGate";
import { CustomerFormDialog } from "./CustomerFormDialog";
import { messageFrom } from "@/features/dashboard/CheckInWidget";
import { DEAL_STAGE_META, type DealStage } from "@convex/lib/domain";

type CustomerRow = Doc<"customers"> & {
  owner: { name: string; avatarUrl: string | null } | null;
  openDeals: number;
  pipelineValue: number;
  wonValue: number;
  canEdit: boolean;
};

type PipelineDeal = Doc<"deals"> & {
  customerName: string;
  owner: { name: string; avatarUrl: string | null } | null;
};

export function CustomersView() {
  const router = useRouter();
  const params = useSearchParams();

  const view = params.get("view") === "pipeline" ? "pipeline" : "table";
  const type = params.get("type") as "lead" | "customer" | null;
  const [createOpen, setCreateOpen] = React.useState(params.get("new") === "1");

  const customers = useQuery(api.customers.list, { type: type ?? undefined });
  const pipeline = useQuery(api.customers.pipeline, {});
  const summary = useQuery(api.customers.summary);

  function setParam(key: string, value: string | undefined) {
    const next = new URLSearchParams(params.toString());
    if (!value) next.delete(key);
    else next.set(key, value);
    next.delete("new");
    router.replace(`/customers?${next.toString()}`, { scroll: false });
  }

  const columns = React.useMemo<Column<CustomerRow>[]>(
    () => [
      {
        id: "name",
        header: "Customer",
        primary: true,
        sortable: true,
        sortValue: (customer) => customer.name.toLowerCase(),
        cell: (customer) => (
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <p className="truncate font-medium text-fg">{customer.name}</p>
              <Badge tone={customer.type === "lead" ? "wait" : "good"} size="sm">
                {customer.type === "lead" ? "Lead" : "Customer"}
              </Badge>
            </div>
            <p className="mt-0.5 truncate text-eyebrow text-fg-subtle">
              {customer.industry ?? "—"}
              {customer.contactPerson ? ` · ${customer.contactPerson}` : ""}
            </p>
          </div>
        ),
      },
      {
        id: "owner",
        header: "Owner",
        hideBelow: "lg",
        cell: (customer) =>
          customer.owner ? (
            <div className="flex items-center gap-2">
              <Avatar
                name={customer.owner.name}
                src={customer.owner.avatarUrl}
                size="xs"
              />
              <span className="truncate text-meta text-fg-muted">
                {customer.owner.name}
              </span>
            </div>
          ) : (
            <span className="text-meta text-fg-subtle">Unassigned</span>
          ),
      },
      {
        id: "deals",
        header: "Open deals",
        align: "right",
        sortable: true,
        sortValue: (customer) => customer.openDeals,
        cell: (customer) => (
          <span className="text-meta tabular text-fg-muted">
            {customer.openDeals}
          </span>
        ),
      },
      {
        id: "pipeline",
        header: "Pipeline",
        align: "right",
        sortable: true,
        sortValue: (customer) => customer.pipelineValue,
        cell: (customer) => (
          <span className="text-meta tabular text-fg">
            {customer.pipelineValue > 0
              ? formatCurrency(customer.pipelineValue, undefined, { compact: true })
              : "—"}
          </span>
        ),
      },
      {
        id: "won",
        header: "Won",
        align: "right",
        hideBelow: "xl",
        sortable: true,
        sortValue: (customer) => customer.wonValue,
        cell: (customer) => (
          <span className="text-meta tabular text-good">
            {customer.wonValue > 0
              ? formatCurrency(customer.wonValue, undefined, { compact: true })
              : "—"}
          </span>
        ),
      },
      {
        id: "health",
        header: "Health",
        hideBelow: "xl",
        width: "8rem",
        sortable: true,
        sortValue: (customer) => customer.healthScore ?? 0,
        cell: (customer) => (
          <ProgressBar
            value={customer.healthScore ?? 0}
            size="sm"
            tone={
              (customer.healthScore ?? 0) >= 70
                ? "good"
                : (customer.healthScore ?? 0) >= 45
                  ? "brand"
                  : "bad"
            }
          />
        ),
      },
    ],
    [],
  );

  return (
    <div className="space-y-5">
      <PageHeader
        title="Customers"
        description="Clients, leads and the deals moving through the pipeline."
        actions={
          <PermissionGate capability="customer.write">
            <Button
              variant="primary"
              icon={<Plus />}
              onClick={() => setCreateOpen(true)}
            >
              Add customer
            </Button>
          </PermissionGate>
        }
      />

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Customers"
          value={summary?.customers ?? 0}
          sublabel={`${summary?.leads ?? 0} leads in progress`}
          icon={<Building2 />}
          tone="brand"
        />
        <StatCard
          label="Open pipeline"
          value={formatCurrency(summary?.pipelineValue ?? 0, undefined, {
            compact: true,
          })}
          sublabel={`${summary?.openDeals ?? 0} open deals`}
          icon={<TrendingUp />}
          tone="active"
        />
        <StatCard
          label="Weighted value"
          value={formatCurrency(summary?.weightedValue ?? 0, undefined, {
            compact: true,
          })}
          sublabel="Adjusted for stage probability"
          icon={<TrendingUp />}
          tone="wait"
        />
        <StatCard
          label="Win rate"
          value={`${summary?.winRate ?? 0}%`}
          sublabel={formatCurrency(summary?.wonValue ?? 0, undefined, {
            compact: true,
          })}
          icon={<Handshake />}
          tone="good"
        />
      </div>

      <Card>
        <div className="flex flex-wrap items-center gap-2 p-3">
          <SegmentedControl
            value={view}
            onValueChange={(value) =>
              setParam("view", value === "table" ? undefined : value)
            }
            aria-label="Customer view"
            options={[
              { value: "table", label: "Table", icon: <Table2 /> },
              { value: "pipeline", label: "Pipeline", icon: <Columns3 /> },
            ]}
          />
          {view === "table" && (
            <SimpleSelect
              size="sm"
              className="w-auto min-w-[9rem]"
              aria-label="Filter by type"
              value={type ?? "all"}
              onValueChange={(value) =>
                setParam("type", value === "all" ? undefined : value)
              }
              options={[
                { value: "all", label: "All" },
                { value: "customer", label: "Customers" },
                { value: "lead", label: "Leads" },
              ]}
            />
          )}
        </div>
      </Card>

      {view === "table" ? (
        <Card className="overflow-hidden">
          <DataTable
            data={customers ?? []}
            columns={columns}
            getRowId={(customer) => customer._id}
            onRowClick={(customer) => router.push(`/customers/${customer._id}`)}
            loading={customers === undefined}
            responsive="cards"
            caption="Customers and leads"
            empty={
              <EmptyState
                icon={<Building2 />}
                title="No customers yet"
                description="Add a customer or lead to start tracking deals against them."
              />
            }
          />
        </Card>
      ) : (
        <PipelineBoard columns={pipeline} />
      )}

      <CustomerFormDialog open={createOpen} onOpenChange={setCreateOpen} />
    </div>
  );
}

/** CRM pipeline with drag-and-drop between stages. */
function PipelineBoard({
  columns,
}: {
  columns:
    | {
        stage: DealStage;
        label: string;
        deals: PipelineDeal[];
        count: number;
        value: number;
      }[]
    | undefined;
}) {
  const setStage = useMutation(api.customers.setDealStage);
  const [dragging, setDragging] = React.useState<PipelineDeal | null>(null);
  const [optimistic, setOptimistic] = React.useState<Record<string, DealStage>>({});

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor),
  );

  const resolved = React.useMemo(() => {
    if (!columns) return undefined;
    const all = columns.flatMap((column) => column.deals);
    const stages = columns.map((column) => column.stage);

    return stages.map((stage) => {
      const deals = all.filter(
        (deal) => (optimistic[deal._id] ?? deal.stage) === stage,
      );
      return {
        stage,
        label: DEAL_STAGE_META[stage].label,
        deals,
        count: deals.length,
        value: deals.reduce((sum, deal) => sum + deal.value, 0),
      };
    });
  }, [columns, optimistic]);

  function handleDragStart(event: DragStartEvent) {
    const deal = columns
      ?.flatMap((column) => column.deals)
      .find((d) => d._id === event.active.id);
    setDragging(deal ?? null);
  }

  async function handleDragEnd(event: DragEndEvent) {
    setDragging(null);
    const { active, over } = event;
    if (!over) return;

    const dealId = active.id as Id<"deals">;
    const target = over.id as DealStage;
    const deal = columns?.flatMap((c) => c.deals).find((d) => d._id === dealId);
    if (!deal || deal.stage === target) return;

    // "Lost" requires a reason, which needs a form — send them to the detail
    // page rather than silently dropping the requirement.
    if (target === "lost") {
      toast.info("Mark a deal as lost from its customer page, with a reason.");
      return;
    }

    setOptimistic((current) => ({ ...current, [dealId]: target }));
    try {
      await setStage({ dealId, stage: target });
      setOptimistic((current) => {
        const next = { ...current };
        delete next[dealId];
        return next;
      });
    } catch (error) {
      setOptimistic((current) => {
        const next = { ...current };
        delete next[dealId];
        return next;
      });
      toast.error(messageFrom(error, "Could not move that deal."));
    }
  }

  if (resolved === undefined) {
    return (
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        {Array.from({ length: 5 }).map((_, i) => (
          <Skeleton key={i} className="h-80" />
        ))}
      </div>
    );
  }

  return (
    <DndContext
      sensors={sensors}
      collisionDetection={closestCorners}
      onDragStart={handleDragStart}
      onDragEnd={handleDragEnd}
      onDragCancel={() => setDragging(null)}
    >
      <div className="flex snap-x snap-mandatory gap-3 overflow-x-auto pb-2 xl:grid xl:grid-cols-5 xl:overflow-visible">
        {resolved.map((column) => (
          <PipelineColumn key={column.stage} column={column} />
        ))}
      </div>

      <DragOverlay>{dragging && <DealCard deal={dragging} overlay />}</DragOverlay>
    </DndContext>
  );
}

function PipelineColumn({
  column,
}: {
  column: {
    stage: DealStage;
    label: string;
    deals: PipelineDeal[];
    count: number;
    value: number;
  };
}) {
  const { setNodeRef, isOver } = useDroppable({ id: column.stage });
  const meta = DEAL_STAGE_META[column.stage];

  return (
    <section
      ref={setNodeRef}
      aria-label={`${column.label} — ${column.count} deals`}
      className={cn(
        "flex min-w-[16rem] shrink-0 snap-start flex-col rounded-[var(--radius-lg)] border xl:min-w-0",
        isOver ? "border-line-brand bg-brand-500/[0.04]" : "border-line-subtle bg-surface/60",
        "transition-colors duration-[var(--dur-fast)]",
      )}
    >
      <header className="border-b border-line-subtle px-3 py-2.5">
        <div className="flex items-center gap-2">
          <span className={cn("size-1.5 rounded-full", toneBg[meta.tone])} aria-hidden />
          <h3 className="text-label font-medium text-fg">{column.label}</h3>
          <span className="ml-auto text-meta tabular text-fg-subtle">
            {column.count}
          </span>
        </div>
        <p className="mt-1 text-eyebrow tabular text-fg-subtle">
          {formatCurrency(column.value, undefined, { compact: true })}
        </p>
      </header>

      <div className="flex-1 space-y-2 p-2">
        {column.deals.length === 0 ? (
          <p className="px-2 py-8 text-center text-meta text-fg-subtle">Empty</p>
        ) : (
          column.deals.map((deal) => <DealCard key={deal._id} deal={deal} />)
        )}
      </div>
    </section>
  );
}

function DealCard({ deal, overlay = false }: { deal: PipelineDeal; overlay?: boolean }) {
  const { attributes, listeners, setNodeRef, transform, isDragging } = useDraggable({
    id: deal._id,
  });

  return (
    <article
      ref={overlay ? undefined : setNodeRef}
      style={overlay ? undefined : { transform: CSS.Translate.toString(transform) }}
      className={cn(
        "lit-edge group rounded-[var(--radius-md)] border border-line-subtle bg-elevated p-3",
        "shadow-[var(--elev-1)] transition-[border-color] hover:border-line",
        isDragging && !overlay && "opacity-40",
        overlay && "rotate-1 border-line-brand shadow-[var(--elev-3)]",
      )}
    >
      <div className="flex items-start gap-2">
        <button
          type="button"
          className={cn(
            "-ml-1 mt-0.5 cursor-grab touch-none rounded p-0.5 text-fg-subtle",
            "opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100",
          )}
          aria-label={`Move ${deal.title}`}
          {...(overlay ? {} : listeners)}
          {...(overlay ? {} : attributes)}
        >
          <GripVertical className="size-3.5" />
        </button>
        <a
          href={`/customers/${deal.customerId}`}
          className="min-w-0 flex-1 text-meta leading-snug text-fg hover:text-brand-400"
        >
          {deal.title}
        </a>
      </div>

      <p className="mt-2 text-eyebrow text-fg-subtle">{deal.customerName}</p>

      <div className="mt-2.5 flex items-center justify-between gap-2">
        <span className="text-meta font-medium tabular text-fg">
          {formatCurrency(deal.value, undefined, { compact: true })}
        </span>
        <span className="text-eyebrow tabular text-fg-subtle">
          {deal.probability}%
        </span>
      </div>

      {deal.expectedCloseDate && (
        <p className="mt-1.5 text-eyebrow text-fg-subtle">
          Close {formatDate(deal.expectedCloseDate)}
        </p>
      )}

      {deal.owner && (
        <div className="mt-2.5 flex items-center gap-1.5 border-t border-line-subtle pt-2">
          <Avatar name={deal.owner.name} src={deal.owner.avatarUrl} size="xs" />
          <span className="truncate text-eyebrow text-fg-subtle">
            {deal.owner.name}
          </span>
        </div>
      )}
    </article>
  );
}
