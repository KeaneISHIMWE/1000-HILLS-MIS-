import { defineSchema, defineTable } from "convex/server";
import { v, type VLiteral } from "convex/values";
import { authTables } from "@convex-dev/auth/server";

/**
 * Enum validators from a literal list. `T` infers as the union of the values
 * passed, so the generated `Doc` types keep the exact string-literal union
 * rather than widening to `string` — which is what makes exhaustive switches
 * and the `*_META` lookup tables in `lib/domain.ts` typecheck.
 */
const literals = <T extends string>(...values: [T, T, ...T[]]) =>
  v.union(
    ...(values.map((value) => v.literal(value)) as unknown as [
      VLiteral<T>,
      VLiteral<T>,
      ...VLiteral<T>[],
    ]),
  );

const role = literals("employee", "manager", "hr", "accounting", "admin");
const taskStatus = literals("todo", "in_progress", "review", "completed");
const priority = literals("low", "medium", "high", "urgent");
const reportStatus = literals("draft", "submitted", "approved", "changes_requested");
const requestStatus = literals(
  "pending",
  "approved",
  "rejected",
  "changes_requested",
  "cancelled",
);
const attendanceStatus = literals(
  "present",
  "late",
  "absent",
  "remote",
  "leave",
  "holiday",
);

/** Uploaded file, resolved to a URL at read time via `ctx.storage.getUrl`. */
const attachment = v.object({
  storageId: v.id("_storage"),
  name: v.string(),
  size: v.number(),
  contentType: v.optional(v.string()),
  uploadedBy: v.optional(v.id("employees")),
  uploadedAt: v.optional(v.number()),
});

export default defineSchema({
  // Convex Auth: `users`, `authSessions`, `authAccounts`, … ------------------
  ...authTables,

  // --- Organisation ---------------------------------------------------------

  departments: defineTable({
    name: v.string(),
    code: v.string(),
    description: v.optional(v.string()),
    headEmployeeId: v.optional(v.id("employees")),
    /** Chart token key (`chart-1`…`chart-6`) so a department reads consistently. */
    colorKey: v.optional(v.string()),
  }).index("by_code", ["code"]),

  /**
   * The application-level identity. `users` is owned by Convex Auth and holds
   * only credentials; everything the business cares about lives here.
   */
  employees: defineTable({
    userId: v.optional(v.id("users")),
    employeeCode: v.string(),
    firstName: v.string(),
    lastName: v.string(),
    email: v.string(),
    phone: v.optional(v.string()),
    avatarStorageId: v.optional(v.id("_storage")),
    jobTitle: v.string(),
    departmentId: v.optional(v.id("departments")),
    managerId: v.optional(v.id("employees")),
    role,
    /** Per-employee grants layered on top of the role, from Admin → Permissions. */
    extraCapabilities: v.optional(v.array(v.string())),
    status: literals("active", "suspended", "offboarded"),
    employmentType: literals("full_time", "part_time", "contract", "intern"),
    hireDate: v.number(),
    location: v.optional(v.string()),
    bio: v.optional(v.string()),
  })
    .index("by_user", ["userId"])
    .index("by_email", ["email"])
    .index("by_code", ["employeeCode"])
    .index("by_department", ["departmentId"])
    .index("by_manager", ["managerId"])
    .index("by_role", ["role"])
    .searchIndex("search_name", {
      searchField: "firstName",
      filterFields: ["status", "departmentId"],
    }),

  // --- Tasks ----------------------------------------------------------------

  tasks: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    assigneeId: v.optional(v.id("employees")),
    creatorId: v.id("employees"),
    departmentId: v.optional(v.id("departments")),
    priority,
    status: taskStatus,
    dueDate: v.optional(v.number()),
    startDate: v.optional(v.number()),
    /** 0–100. Set explicitly, or snapped to 100 when status becomes completed. */
    progress: v.number(),
    tags: v.optional(v.array(v.string())),
    attachments: v.optional(v.array(attachment)),
    completedAt: v.optional(v.number()),
    archivedAt: v.optional(v.number()),
  })
    .index("by_assignee_status", ["assigneeId", "status"])
    .index("by_department_status", ["departmentId", "status"])
    .index("by_status", ["status"])
    .index("by_due_date", ["dueDate"])
    .index("by_creator", ["creatorId"])
    .searchIndex("search_title", {
      searchField: "title",
      filterFields: ["status", "assigneeId", "departmentId"],
    }),

  taskComments: defineTable({
    taskId: v.id("tasks"),
    authorId: v.id("employees"),
    body: v.string(),
    attachments: v.optional(v.array(attachment)),
    editedAt: v.optional(v.number()),
  }).index("by_task", ["taskId"]),

  /** Immutable trail rendered as the activity feed on task detail. */
  taskActivity: defineTable({
    taskId: v.id("tasks"),
    actorId: v.id("employees"),
    type: literals(
      "created",
      "status_changed",
      "assigned",
      "priority_changed",
      "due_date_changed",
      "progress_changed",
      "comment_added",
      "attachment_added",
    ),
    from: v.optional(v.string()),
    to: v.optional(v.string()),
  }).index("by_task", ["taskId"]),

  // --- Reports --------------------------------------------------------------

  reports: defineTable({
    employeeId: v.id("employees"),
    departmentId: v.optional(v.id("departments")),
    periodType: literals("daily", "weekly"),
    /** "yyyy-MM-dd" — the day, or the Monday of the week for weekly reports. */
    reportDate: v.string(),
    tasksCompleted: v.optional(v.array(v.id("tasks"))),
    workPerformed: v.string(),
    challenges: v.optional(v.string()),
    achievements: v.optional(v.string()),
    nextSteps: v.optional(v.string()),
    hoursWorked: v.optional(v.number()),
    attachments: v.optional(v.array(attachment)),
    status: reportStatus,
    submittedAt: v.optional(v.number()),
    reviewerId: v.optional(v.id("employees")),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
  })
    .index("by_employee_date", ["employeeId", "reportDate"])
    .index("by_status", ["status"])
    .index("by_department_date", ["departmentId", "reportDate"])
    .index("by_reviewer", ["reviewerId"])
    .index("by_date", ["reportDate"]),

  // --- Attendance -----------------------------------------------------------

  attendance: defineTable({
    employeeId: v.id("employees"),
    /** "yyyy-MM-dd". One row per employee per day. */
    date: v.string(),
    checkInAt: v.optional(v.number()),
    checkOutAt: v.optional(v.number()),
    workedMinutes: v.optional(v.number()),
    status: attendanceStatus,
    source: v.optional(literals("web", "auto", "manual")),
    note: v.optional(v.string()),
    location: v.optional(v.string()),
    /** Set when an HR user overrides the record; surfaced in the UI. */
    editedBy: v.optional(v.id("employees")),
    editedAt: v.optional(v.number()),
  })
    .index("by_employee_date", ["employeeId", "date"])
    .index("by_date", ["date"])
    .index("by_employee", ["employeeId"]),

  // --- Payroll --------------------------------------------------------------

  /** Compensation, split from `employees` so it can be permissioned separately. */
  salaryProfiles: defineTable({
    employeeId: v.id("employees"),
    baseSalary: v.number(),
    currency: v.string(),
    effectiveFrom: v.number(),
    bankName: v.optional(v.string()),
    bankAccountLast4: v.optional(v.string()),
    taxId: v.optional(v.string()),
    updatedBy: v.optional(v.id("employees")),
  }).index("by_employee", ["employeeId"]),

  payrollPeriods: defineTable({
    label: v.string(),
    startDate: v.string(),
    endDate: v.string(),
    payDate: v.string(),
    status: literals("draft", "processing", "approved", "paid"),
    currency: v.string(),
    createdBy: v.id("employees"),
    approvedBy: v.optional(v.id("employees")),
    approvedAt: v.optional(v.number()),
    paidAt: v.optional(v.number()),
    note: v.optional(v.string()),
  })
    .index("by_status", ["status"])
    .index("by_start", ["startDate"]),

  payrollRecords: defineTable({
    periodId: v.id("payrollPeriods"),
    employeeId: v.id("employees"),
    baseSalary: v.number(),
    allowances: v.array(v.object({ label: v.string(), amount: v.number() })),
    deductions: v.array(
      v.object({
        label: v.string(),
        amount: v.number(),
        type: literals("tax", "pension", "insurance", "loan", "other"),
      }),
    ),
    grossPay: v.number(),
    totalDeductions: v.number(),
    netPay: v.number(),
    currency: v.string(),
    daysWorked: v.optional(v.number()),
    note: v.optional(v.string()),
  })
    .index("by_period_employee", ["periodId", "employeeId"])
    .index("by_employee", ["employeeId"])
    .index("by_period", ["periodId"]),

  // --- Customers (CRM) ------------------------------------------------------

  customers: defineTable({
    name: v.string(),
    type: literals("lead", "customer"),
    industry: v.optional(v.string()),
    email: v.optional(v.string()),
    phone: v.optional(v.string()),
    website: v.optional(v.string()),
    address: v.optional(v.string()),
    contactPerson: v.optional(v.string()),
    contactRole: v.optional(v.string()),
    ownerId: v.optional(v.id("employees")),
    source: v.optional(v.string()),
    tags: v.optional(v.array(v.string())),
    /** 0–100, drives the health indicator on the customer list. */
    healthScore: v.optional(v.number()),
    archivedAt: v.optional(v.number()),
  })
    .index("by_type", ["type"])
    .index("by_owner", ["ownerId"])
    .searchIndex("search_name", {
      searchField: "name",
      filterFields: ["type", "ownerId"],
    }),

  deals: defineTable({
    customerId: v.id("customers"),
    title: v.string(),
    value: v.number(),
    currency: v.string(),
    stage: literals("qualification", "proposal", "negotiation", "won", "lost"),
    probability: v.number(),
    expectedCloseDate: v.optional(v.number()),
    closedAt: v.optional(v.number()),
    ownerId: v.optional(v.id("employees")),
    lostReason: v.optional(v.string()),
    /** Position within its pipeline column, for drag-and-drop ordering. */
    order: v.optional(v.number()),
  })
    .index("by_customer", ["customerId"])
    .index("by_stage", ["stage"])
    .index("by_owner", ["ownerId"]),

  customerNotes: defineTable({
    customerId: v.id("customers"),
    dealId: v.optional(v.id("deals")),
    authorId: v.id("employees"),
    kind: literals("note", "call", "meeting", "site_visit"),
    body: v.string(),
    occurredAt: v.optional(v.number()),
  }).index("by_customer", ["customerId"]),

  followUps: defineTable({
    customerId: v.id("customers"),
    dealId: v.optional(v.id("deals")),
    assigneeId: v.id("employees"),
    dueDate: v.number(),
    note: v.string(),
    completedAt: v.optional(v.number()),
  })
    .index("by_customer", ["customerId"])
    .index("by_assignee", ["assigneeId"])
    .index("by_due", ["dueDate"]),

  // --- Announcements --------------------------------------------------------

  announcements: defineTable({
    title: v.string(),
    body: v.string(),
    category: literals("general", "policy", "event", "urgent"),
    authorId: v.id("employees"),
    /** Empty arrays mean "everyone"; otherwise the union of both filters. */
    audienceDepartments: v.optional(v.array(v.id("departments"))),
    audienceRoles: v.optional(v.array(role)),
    pinned: v.boolean(),
    publishedAt: v.number(),
    expiresAt: v.optional(v.number()),
    eventAt: v.optional(v.number()),
    attachments: v.optional(v.array(attachment)),
  })
    .index("by_published", ["publishedAt"])
    .index("by_category", ["category"]),

  announcementReads: defineTable({
    announcementId: v.id("announcements"),
    employeeId: v.id("employees"),
    readAt: v.number(),
  })
    .index("by_employee", ["employeeId"])
    .index("by_announcement_employee", ["announcementId", "employeeId"]),

  // --- Meetings -------------------------------------------------------------

  meetings: defineTable({
    title: v.string(),
    startAt: v.number(),
    endAt: v.number(),
    location: v.optional(v.string()),
    organizerId: v.id("employees"),
    participantIds: v.array(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    agenda: v.optional(v.array(v.string())),
    notes: v.optional(v.string()),
    decisions: v.optional(v.array(v.string())),
    status: literals("scheduled", "completed", "cancelled"),
    /** Recorded at minute-taking time so absentees are visible in the record. */
    attendeeIds: v.optional(v.array(v.id("employees"))),
    attachments: v.optional(v.array(attachment)),
    minutesRecordedBy: v.optional(v.id("employees")),
    minutesRecordedAt: v.optional(v.number()),
  })
    .index("by_start", ["startAt"])
    .index("by_organizer", ["organizerId"])
    .index("by_status", ["status"])
    .index("by_department", ["departmentId"]),

  actionItems: defineTable({
    meetingId: v.id("meetings"),
    description: v.string(),
    assigneeId: v.optional(v.id("employees")),
    dueDate: v.optional(v.number()),
    status: literals("open", "in_progress", "done"),
    linkedTaskId: v.optional(v.id("tasks")),
  })
    .index("by_meeting", ["meetingId"])
    .index("by_assignee", ["assigneeId"]),

  // --- Leave & remote work --------------------------------------------------

  leaveRequests: defineTable({
    employeeId: v.id("employees"),
    leaveType: literals(
      "annual",
      "sick",
      "maternity",
      "paternity",
      "compassionate",
      "unpaid",
      "study",
    ),
    startDate: v.string(),
    endDate: v.string(),
    /** Working days, computed server-side — never trusted from the client. */
    days: v.number(),
    reason: v.string(),
    document: v.optional(attachment),
    status: requestStatus,
    reviewerId: v.optional(v.id("employees")),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
  })
    .index("by_employee", ["employeeId"])
    .index("by_status", ["status"])
    .index("by_reviewer", ["reviewerId"])
    .index("by_start", ["startDate"]),

  remoteWorkRequests: defineTable({
    employeeId: v.id("employees"),
    startDate: v.string(),
    endDate: v.string(),
    days: v.number(),
    reason: v.string(),
    workLocation: literals("home", "client_site", "field", "other_office"),
    locationDetail: v.optional(v.string()),
    expectedStartTime: v.optional(v.string()),
    expectedEndTime: v.optional(v.string()),
    status: requestStatus,
    reviewerId: v.optional(v.id("employees")),
    reviewedAt: v.optional(v.number()),
    reviewNote: v.optional(v.string()),
  })
    .index("by_employee", ["employeeId"])
    .index("by_status", ["status"])
    .index("by_reviewer", ["reviewerId"])
    .index("by_start", ["startDate"]),

  leaveBalances: defineTable({
    employeeId: v.id("employees"),
    year: v.number(),
    entries: v.array(
      v.object({
        leaveType: v.string(),
        entitled: v.number(),
        used: v.number(),
        pending: v.number(),
      }),
    ),
  }).index("by_employee_year", ["employeeId", "year"]),

  // --- Goals ----------------------------------------------------------------

  goals: defineTable({
    title: v.string(),
    description: v.optional(v.string()),
    level: literals("company", "department", "team", "individual"),
    ownerId: v.id("employees"),
    departmentId: v.optional(v.id("departments")),
    /** Cascade: an individual goal can roll up into a department or company goal. */
    parentGoalId: v.optional(v.id("goals")),
    startDate: v.number(),
    deadline: v.number(),
    /** Derived from key results when any exist, otherwise set manually. */
    progress: v.number(),
    status: literals("on_track", "at_risk", "off_track", "completed"),
    quarter: v.optional(v.string()),
    completedAt: v.optional(v.number()),
  })
    .index("by_owner", ["ownerId"])
    .index("by_level", ["level"])
    .index("by_department", ["departmentId"])
    .index("by_parent", ["parentGoalId"])
    .index("by_status", ["status"]),

  keyResults: defineTable({
    goalId: v.id("goals"),
    title: v.string(),
    metricType: literals("number", "percent", "currency", "boolean"),
    startValue: v.number(),
    targetValue: v.number(),
    currentValue: v.number(),
    unit: v.optional(v.string()),
    ownerId: v.optional(v.id("employees")),
  }).index("by_goal", ["goalId"]),

  // --- Support --------------------------------------------------------------

  tickets: defineTable({
    /** Human-facing reference, e.g. "THT-1042". */
    ticketNumber: v.string(),
    subject: v.string(),
    description: v.string(),
    category: literals(
      "technical",
      "hr",
      "administrative",
      "operational",
      "finance",
      "facilities",
    ),
    priority,
    status: literals("open", "in_progress", "waiting", "resolved", "closed"),
    requesterId: v.id("employees"),
    assigneeId: v.optional(v.id("employees")),
    departmentId: v.optional(v.id("departments")),
    attachments: v.optional(v.array(attachment)),
    slaDueAt: v.optional(v.number()),
    slaBreached: v.optional(v.boolean()),
    firstResponseAt: v.optional(v.number()),
    resolvedAt: v.optional(v.number()),
    closedAt: v.optional(v.number()),
  })
    .index("by_requester", ["requesterId"])
    .index("by_assignee", ["assigneeId"])
    .index("by_status", ["status"])
    .index("by_number", ["ticketNumber"])
    .searchIndex("search_subject", {
      searchField: "subject",
      filterFields: ["status", "category", "requesterId"],
    }),

  ticketMessages: defineTable({
    ticketId: v.id("tickets"),
    authorId: v.id("employees"),
    body: v.string(),
    /** Internal notes are hidden from the requester. */
    internal: v.boolean(),
    attachments: v.optional(v.array(attachment)),
  }).index("by_ticket", ["ticketId"]),

  // --- Communication (Mail & Chat, relayed through Dime Mail) ---------------

  /**
   * The outbound and inbound mail queue.
   *
   * Every message the system sends leaves a row here before it is handed to Dime
   * Mail, and the row keeps its delivery outcome. That is deliberate: "was the
   * meeting invite actually sent?" is a question that gets asked, and an
   * unrecorded `fetch` inside a mutation cannot answer it. Mail is queued from
   * the mutation that caused it and delivered by a scheduled action, so a failed
   * relay never rolls back the business change that triggered it.
   */
  emailMessages: defineTable({
    to: v.array(v.string()),
    cc: v.optional(v.array(v.string())),
    subject: v.string(),
    /** Plain text. Dime Mail wraps it — the system never composes HTML. */
    body: v.string(),
    /** Why this was sent: `meeting_invite`, `welcome`, `mail`, `chat`, … */
    kind: v.string(),
    fromEmployeeId: v.optional(v.id("employees")),
    /** Set when the row is the relay of an in-app mail message. */
    mailMessageId: v.optional(v.id("mailMessages")),
    status: literals("queued", "sent", "failed", "dropped"),
    attempts: v.number(),
    /** Dime Mail's own id for the message, for reconciling against their logs. */
    providerId: v.optional(v.string()),
    error: v.optional(v.string()),
    sentAt: v.optional(v.number()),
  })
    .index("by_status", ["status"])
    .index("by_kind", ["kind"])
    .index("by_mail_message", ["mailMessageId"]),

  /**
   * In-app mail. One row per message; `threadId` is what makes a conversation.
   *
   * An internal message is delivered in-app *and* relayed to the recipient's
   * business address through Dime Mail, so the two inboxes agree. Replies from
   * outside arrive back through the Dime Mail inbound webhook as `inbound` rows
   * on the same thread.
   */
  mailMessages: defineTable({
    threadId: v.string(),
    subject: v.string(),
    body: v.string(),
    direction: literals("internal", "outbound", "inbound"),
    fromEmployeeId: v.optional(v.id("employees")),
    fromAddress: v.string(),
    fromName: v.optional(v.string()),
    toEmployeeIds: v.array(v.id("employees")),
    toAddresses: v.array(v.string()),
    ccAddresses: v.optional(v.array(v.string())),
    attachments: v.optional(v.array(attachment)),
    inReplyTo: v.optional(v.id("mailMessages")),
    relayEmailId: v.optional(v.id("emailMessages")),
  })
    .index("by_thread", ["threadId"])
    .index("by_sender", ["fromEmployeeId"])
    .searchIndex("search_subject", {
      searchField: "subject",
      filterFields: ["direction"],
    }),

  /**
   * Per-recipient state for a mail message — which folder it sits in, whether it
   * has been read. Split from the message so one message can be filed
   * differently by each person who received it.
   */
  mailStates: defineTable({
    messageId: v.id("mailMessages"),
    employeeId: v.id("employees"),
    /** Denormalised so a folder listing does not have to load every message. */
    threadId: v.string(),
    folder: literals("inbox", "sent", "archive", "trash"),
    readAt: v.optional(v.number()),
    starred: v.optional(v.boolean()),
  })
    .index("by_employee_folder", ["employeeId", "folder"])
    .index("by_employee_read", ["employeeId", "readAt"])
    .index("by_employee_thread", ["employeeId", "threadId"])
    .index("by_message", ["messageId"]),

  /**
   * Chat channels — a direct pair or a named group.
   *
   * `directKey` is the two member ids sorted and joined, which is what keeps a
   * direct channel unique: opening a chat with someone twice reuses the channel
   * instead of creating a second one.
   */
  chatChannels: defineTable({
    kind: literals("direct", "group"),
    name: v.optional(v.string()),
    topic: v.optional(v.string()),
    memberIds: v.array(v.id("employees")),
    directKey: v.optional(v.string()),
    createdBy: v.id("employees"),
    lastMessageAt: v.optional(v.number()),
    lastMessagePreview: v.optional(v.string()),
    lastMessageAuthorId: v.optional(v.id("employees")),
  })
    .index("by_direct_key", ["directKey"])
    .index("by_last_message", ["lastMessageAt"]),

  chatMessages: defineTable({
    channelId: v.id("chatChannels"),
    authorId: v.id("employees"),
    body: v.string(),
    attachments: v.optional(v.array(attachment)),
    editedAt: v.optional(v.number()),
    /** Set when the message was also relayed to Dime Mail for absent members. */
    relayedAt: v.optional(v.number()),
  }).index("by_channel", ["channelId"]),

  /** Read cursor per member, which is what the unread badge counts against. */
  chatReads: defineTable({
    channelId: v.id("chatChannels"),
    employeeId: v.id("employees"),
    lastReadAt: v.number(),
  })
    .index("by_channel_employee", ["channelId", "employeeId"])
    .index("by_employee", ["employeeId"]),

  // --- Cross-cutting --------------------------------------------------------

  notifications: defineTable({
    employeeId: v.id("employees"),
    type: v.string(),
    title: v.string(),
    body: v.optional(v.string()),
    href: v.optional(v.string()),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    actorId: v.optional(v.id("employees")),
    readAt: v.optional(v.number()),
  })
    // Unread badge and list both read from this; `readAt` in the index lets the
    // unread query stay a range scan rather than a filter over all history.
    .index("by_employee_read", ["employeeId", "readAt"])
    .index("by_employee", ["employeeId"]),

  auditLogs: defineTable({
    actorId: v.optional(v.id("employees")),
    action: v.string(),
    entityType: v.optional(v.string()),
    entityId: v.optional(v.string()),
    severity: literals("info", "warning", "critical"),
    meta: v.optional(v.string()),
  })
    .index("by_actor", ["actorId"])
    .index("by_entity", ["entityType", "entityId"])
    .index("by_severity", ["severity"]),
});
