import {
  CheckSquare,
  Clock,
  MessageSquare,
  FileText,
  FileCheck,
  CalendarDays,
  CalendarCheck,
  Home,
  Megaphone,
  Users,
  ListChecks,
  Target,
  LifeBuoy,
  Reply,
  CheckCircle2,
  Wallet,
  Mail,
  MessagesSquare,
  Activity,
  Bell,
  type LucideIcon,
} from "lucide-react";
import type { NotificationType } from "@convex/lib/domain";

/**
 * Icon per notification type. Kept beside the tray rather than in the domain
 * module so `lib/domain.ts` stays dependency-free and importable by Convex.
 */
export const NOTIFICATION_ICONS: Record<NotificationType | "default", LucideIcon> = {
  task_assigned: CheckSquare,
  task_due: Clock,
  task_comment: MessageSquare,
  report_submitted: FileText,
  report_reviewed: FileCheck,
  leave_requested: CalendarDays,
  leave_reviewed: CalendarCheck,
  remote_requested: Home,
  remote_reviewed: Home,
  announcement_published: Megaphone,
  meeting_reminder: Users,
  meeting_action_item: ListChecks,
  goal_updated: Target,
  ticket_created: LifeBuoy,
  ticket_replied: Reply,
  ticket_resolved: CheckCircle2,
  payroll_published: Wallet,
  mail_received: Mail,
  chat_message: MessagesSquare,
  system_activity: Activity,
  default: Bell,
};
