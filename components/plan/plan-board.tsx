"use client";

import {
  CalendarClock,
  CalendarDays,
  CircleCheck,
  Clock,
  Plus,
  Sparkles,
} from "lucide-react";
import { useState } from "react";

import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@/components/ui/tabs";
import { todayInTimeZone } from "@/lib/domain/dates";
import type { Task } from "@/lib/domain/schemas";
import { useStore } from "@/lib/store/store-provider";
import type { AiMode } from "@/lib/site";

import { MonthCalendar } from "./month-calendar";
import { PlannerPanel } from "./planner-panel";
import { SuggestionList } from "./suggestion-list";
import { TaskDialog } from "./task-dialog";
import { TaskList } from "./task-list";

function priorityRank(priority: Task["priority"]) {
  return priority === "high" ? 0 : priority === "medium" ? 1 : 2;
}

function sortDated(tasks: Task[]) {
  return [...tasks].sort((a, b) => {
    const byDate = (a.targetDate ?? "").localeCompare(b.targetDate ?? "");
    return byDate || priorityRank(a.priority) - priorityRank(b.priority);
  });
}

export function PlanBoard({ mode }: { mode: AiMode }) {
  const { status, state, proposals } = useStore();
  const [addOpen, setAddOpen] = useState(false);
  const today = todayInTimeZone(state.profile.preferences.timezone);

  if (status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="90-day view" title="Your plan" description="Loading your saved plan." />
        <Skeleton className="h-48 w-full rounded-xl" />
        <Skeleton className="h-80 w-full rounded-xl" />
      </div>
    );
  }

  const active = state.tasks.filter(task => task.status !== "completed");
  const upcoming = sortDated(active.filter(task => task.status === "planned" && task.targetDate));
  const unscheduled = active.filter(task => task.status === "planned" && !task.targetDate);
  const deferred = [...active.filter(task => task.status === "deferred")].sort((a, b) =>
    (a.targetDate ?? "9999-12-31").localeCompare(b.targetDate ?? "9999-12-31"));
  const completed = [...state.tasks]
    .filter(task => task.status === "completed")
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const suggestions = proposals.filter(item => item.operation !== "onboard");

  const tabs = [
    { value: "upcoming", label: "Upcoming", count: upcoming.length },
    { value: "unscheduled", label: "Unscheduled", count: unscheduled.length },
    { value: "deferred", label: "Deferred", count: deferred.length },
    { value: "completed", label: "Completed", count: completed.length },
    { value: "calendar", label: "Calendar", count: null },
  ] as const;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="90-day view"
        title="Your plan"
        description={`A flexible plan from ${today}. Suggested dates are choices, not maintenance deadlines.`}
        actions={
          <Button type="button" onClick={() => setAddOpen(true)} size="sm">
            <Plus aria-hidden />
            Add task
          </Button>
        }
      />

      <PlannerPanel mode={mode} />

      {suggestions.length ? (
        <SuggestionList mode={mode} />
      ) : (
        <EmptyState
          icon={Sparkles}
          title="No AI suggestions waiting"
          description="Generate a plan above, or keep your own list. Zero suggestions is a valid result."
        />
      )}

      <Tabs defaultValue="upcoming" className="w-full">
        <TabsList aria-label="Task status" className="grid! h-auto! w-full grid-cols-2 gap-1 sm:grid-cols-3 lg:grid-cols-5">
          {tabs.map(tab => (
            <TabsTrigger key={tab.value} value={tab.value} className="min-h-11 text-muted-foreground">
              {tab.label}
              {tab.count !== null ? (
                <span className="ml-1 text-xs tabular-nums opacity-70">{tab.count}</span>
              ) : null}
            </TabsTrigger>
          ))}
        </TabsList>

        <TabsContent value="upcoming" className="mt-4">
          <TaskList
            tasks={upcoming}
            title="Upcoming"
            description="Accepted tasks with a target date."
            emptyIcon={CalendarClock}
            emptyTitle="No upcoming tasks"
            emptyDescription="Accepted tasks with a date will appear here. An empty plan is fine."
          />
        </TabsContent>

        <TabsContent value="unscheduled" className="mt-4">
          <TaskList
            tasks={unscheduled}
            title="Unscheduled"
            description="Accepted tasks without a date. A date is optional."
            emptyIcon={CalendarDays}
            emptyTitle="Nothing unscheduled"
            emptyDescription="Tasks without a date live here until you choose one."
          />
        </TabsContent>

        <TabsContent value="deferred" className="mt-4">
          <TaskList
            tasks={deferred}
            title="Deferred"
            description="Tasks you moved, with the timing you chose."
            emptyIcon={Clock}
            emptyTitle="No deferred tasks"
            emptyDescription="Tasks you postpone appear here. Nothing is marked overdue."
          />
        </TabsContent>

        <TabsContent value="completed" className="mt-4">
          <TaskList
            tasks={completed}
            title="Completed"
            description="Kept for context. Completing a task never means a UC booking."
            emptyIcon={CircleCheck}
            emptyTitle="No completed tasks"
            emptyDescription="Completed work is kept here for context."
          />
        </TabsContent>

        <TabsContent value="calendar" className="mt-4">
          <MonthCalendar />
        </TabsContent>
      </Tabs>

      <p className="text-xs leading-relaxed text-muted-foreground">
        An empty plan is a valid result. UC HomePlan does not create work where no genuine need is known, and it never books a service.
      </p>

      {addOpen ? (
        <TaskDialog key="plan-add-task" open onOpenChange={open => { if (!open) setAddOpen(false); }} />
      ) : null}
    </div>
  );
}
