/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as admin from "../admin.js";
import type * as announcements from "../announcements.js";
import type * as attendance from "../attendance.js";
import type * as auth from "../auth.js";
import type * as auth_requests from "../auth_requests.js";
import type * as chat from "../chat.js";
import type * as crons from "../crons.js";
import type * as customers from "../customers.js";
import type * as dashboard from "../dashboard.js";
import type * as email from "../email.js";
import type * as employees from "../employees.js";
import type * as files from "../files.js";
import type * as goals from "../goals.js";
import type * as http from "../http.js";
import type * as leave from "../leave.js";
import type * as lib_audit from "../lib/audit.js";
import type * as lib_domain from "../lib/domain.js";
import type * as lib_email from "../lib/email.js";
import type * as lib_guards from "../lib/guards.js";
import type * as lib_mailer from "../lib/mailer.js";
import type * as lib_notify from "../lib/notify.js";
import type * as lib_permissions from "../lib/permissions.js";
import type * as mail from "../mail.js";
import type * as meetings from "../meetings.js";
import type * as notifications from "../notifications.js";
import type * as payroll from "../payroll.js";
import type * as reports from "../reports.js";
import type * as search from "../search.js";
import type * as seed from "../seed.js";
import type * as setup from "../setup.js";
import type * as tasks from "../tasks.js";
import type * as tickets from "../tickets.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  admin: typeof admin;
  announcements: typeof announcements;
  attendance: typeof attendance;
  auth: typeof auth;
  auth_requests: typeof auth_requests;
  chat: typeof chat;
  crons: typeof crons;
  customers: typeof customers;
  dashboard: typeof dashboard;
  email: typeof email;
  employees: typeof employees;
  files: typeof files;
  goals: typeof goals;
  http: typeof http;
  leave: typeof leave;
  "lib/audit": typeof lib_audit;
  "lib/domain": typeof lib_domain;
  "lib/email": typeof lib_email;
  "lib/guards": typeof lib_guards;
  "lib/mailer": typeof lib_mailer;
  "lib/notify": typeof lib_notify;
  "lib/permissions": typeof lib_permissions;
  mail: typeof mail;
  meetings: typeof meetings;
  notifications: typeof notifications;
  payroll: typeof payroll;
  reports: typeof reports;
  search: typeof search;
  seed: typeof seed;
  setup: typeof setup;
  tasks: typeof tasks;
  tickets: typeof tickets;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {};
