import type { Doc, Id } from "@convex/_generated/dataModel";

/** The decorated shape `api.tasks.list` returns — shared by all three views. */
export type TaskListItem = Doc<"tasks"> & {
  assignee: {
    _id: Id<"employees">;
    name: string;
    avatarUrl: string | null;
    jobTitle: string;
  } | null;
  creator: {
    _id: Id<"employees">;
    name: string;
    avatarUrl: string | null;
  } | null;
  departmentName: string | null;
  commentCount: number;
  attachmentCount: number;
};
