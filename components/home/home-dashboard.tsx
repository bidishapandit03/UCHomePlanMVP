"use client";

import Link from "next/link";
import {
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  Clock3,
  House,
  ListChecks,
  Sparkles,
} from "lucide-react";

import { EmptyState } from "@/components/shell/empty-state";
import { PageHeader } from "@/components/shell/page-header";
import { PlannerPanel } from "@/components/plan/planner-panel";
import { SuggestionList } from "@/components/plan/suggestion-list";
import { TaskList } from "@/components/plan/task-list";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import type { Task } from "@/lib/domain/schemas";
import { useStore } from "@/lib/store/store-provider";
import type { AiMode } from "@/lib/site";

function priorityRank(priority: Task["priority"]) {
  return priority === "high" ? 0 : priority === "medium" ? 1 : 2;
}

function sortDated(tasks: Task[]) {
  return [...tasks].sort((a, b) => {
    const byDate = (a.targetDate ?? "").localeCompare(b.targetDate ?? "");
    return byDate || priorityRank(a.priority) - priorityRank(b.priority);
  });
}

function greetingFor(timezone: string, at: Date) {
  const hour = Number(new Intl.DateTimeFormat("en-US", {
    hour: "numeric",
    hour12: false,
    timeZone: timezone,
  }).format(at));
  if (hour < 12) return "Good morning";
  if (hour < 17) return "Good afternoon";
  return "Good evening";
}

function Stat({ label, value, hint }: { label: string; value: number; hint: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3.5">
      <p className="text-2xl font-semibold tabular-nums">{value}</p>
      <p className="text-sm font-medium">{label}</p>
      <p className="mt-0.5 text-xs text-muted-foreground">{hint}</p>
    </div>
  );
}

export function HomeDashboard({ mode }: { mode: AiMode }) {
  const { status, state, proposals } = useStore();
  const timezone = state.profile.preferences.timezone;
  const now = new Date();
  const greeting = greetingFor(timezone, now);
  const dateLabel = new Intl.DateTimeFormat("en-IN", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: timezone,
  }).format(now);

  if (status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader eyebrow="Your home" title="Home" description="A calm view of what is coming up." />
        <Skeleton className="h-56 w-full rounded-xl" />
        <div className="grid gap-3 sm:grid-cols-3">
          {[0, 1, 2].map(item => <Skeleton key={item} className="h-24 rounded-xl" />)}
        </div>
      </div>
    );
  }

  const active = state.tasks.filter(task => task.status !== "completed");
  const upcoming = sortDated(active.filter(task => task.status === "planned" && task.targetDate));
  const waiting = [
    ...active.filter(task => task.status === "planned" && !task.targetDate),
    ...active.filter(task => task.status === "deferred"),
  ];
  const completed = [...state.tasks]
    .filter(task => task.status === "completed")
    .sort((a, b) => (b.completedAt ?? "").localeCompare(a.completedAt ?? ""));
  const suggestions = proposals.filter(item => item.operation !== "onboard");
  const needsSetup = state.profile.rooms.length === 0 && state.assets.length === 0;
  const firstName = state.profile.homeType;

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow={greeting}
        title="Home"
        description={`${dateLabel}. A useful plan can be small, flexible or empty.`}
        actions={
          <Button asChild variant="outline" size="sm">
            <Link href="/my-home">
              <House aria-hidden />
              My Home
            </Link>
          </Button>
        }
      />

      {needsSetup && state.tasks.length === 0 ? (
        <Card className="border-primary/20 bg-accent/60 ring-0">
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <Sparkles className="size-4 text-primary" aria-hidden />
              Start with what you know
            </CardTitle>
            <CardDescription>
              Add a few rooms and appliances, or describe your home in a sentence. Unknown details stay unknown.
            </CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap gap-2">
            <Button asChild size="sm">
              <Link href="/onboarding">
                Set up my home
                <ArrowRight aria-hidden />
              </Link>
            </Button>
            <Button asChild variant="outline" size="sm">
              <Link href="/my-home">Explore sample home</Link>
            </Button>
          </CardContent>
        </Card>
      ) : null}

      <PlannerPanel mode={mode} />

      <div className="grid gap-3 sm:grid-cols-3">
        <Stat label="Upcoming" value={upcoming.length} hint="Accepted tasks with a date" />
        <Stat label="Waiting on a time" value={waiting.length} hint="No date yet or deferred" />
        <Stat label="Completed" value={completed.length} hint="Kept for your context" />
      </div>

      <TaskList
        tasks={upcoming}
        title="Next up"
        description={firstName ? `Accepted tasks for your ${firstName.toLowerCase()}.` : "Accepted tasks with a date."}
        emptyIcon={CalendarClock}
        emptyTitle="Nothing dated yet"
        emptyDescription="An empty plan is a valid result. Add a task only if it is useful."
        allowAdd
        moreHref="/plan"
        limit={4}
      />

      {suggestions.length ? (
        <SuggestionList mode={mode} />
      ) : (
        <section className="space-y-3" aria-labelledby="no-suggestions-heading">
          <h2 id="no-suggestions-heading" className="flex items-center gap-2 text-lg font-semibold">
            <Sparkles className="size-4 text-primary" aria-hidden />
            AI suggestions
          </h2>
          <EmptyState
            icon={Sparkles}
            title="No suggestions waiting"
            description="Generate a plan above when you want ideas. Zero suggestions is a valid answer."
          />
        </section>
      )}

      <TaskList
        tasks={waiting}
        title="Waiting on a time"
        description="Flexible tasks without a date, and tasks you moved."
        emptyIcon={Clock3}
        emptyTitle="Nothing waiting"
        emptyDescription="Every active task has a date you chose."
        allowAdd
        moreHref="/plan"
        limit={3}
      />

      {completed.length ? (
        <TaskList
          tasks={completed}
          title="Recently completed"
          emptyIcon={CheckCircle2}
          emptyTitle="No completed tasks"
          emptyDescription="Completed work is kept here for context."
          moreHref="/plan"
          limit={3}
        />
      ) : null}

      <Card className="ring-0">
        <CardContent className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-muted-foreground">
            Planning only. UC HomePlan never books a service, sends a message or contacts anyone.
          </p>
          <Button asChild variant="outline" size="sm">
            <Link href="/plan">
              <ListChecks aria-hidden />
              Open my plan
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
