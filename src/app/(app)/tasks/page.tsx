import type { Metadata } from "next";
import { Suspense } from "react";
import { TasksView } from "@/features/tasks/TasksView";

export const metadata: Metadata = { title: "Tasks" };

export default function TasksPage() {
  // TasksView reads the view/filter state from the query string, which requires
  // a Suspense boundary in the App Router.
  return (
    <Suspense fallback={null}>
      <TasksView />
    </Suspense>
  );
}
