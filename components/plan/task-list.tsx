"use client";

import Link from "next/link";
import {
  CalendarClock,
  CalendarPlus,
  Check,
  ChevronDown,
  CircleCheck,
  Clock3,
  Lock,
  MoreHorizontal,
  Pencil,
  Sparkles,
  Trash2,
  type LucideIcon,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { EmptyState } from "@/components/shell/empty-state";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { categoryLabels } from "@/lib/catalog/labels";
import { addCalendarDays, todayInTimeZone } from "@/lib/domain/dates";
import type { Task } from "@/lib/domain/schemas";
import { formatShortDate, formatTaskDate } from "@/lib/plan/format";
import { useStore } from "@/lib/store/store-provider";

import { TaskDialog } from "./task-dialog";

function SourceBadge({ task }: { task: Task }) {
  if (task.source === "manual") return null;
  return (
    <Badge variant="outline" className="gap-1">
      <Sparkles className="size-3 text-primary" aria-hidden />
      {task.source === "demo" ? "Demo suggestion" : "AI suggestion"}
    </Badge>
  );
}

function PriorityBadge({ priority }: { priority: Task["priority"] }) {
  if (priority === "medium") return null;
  return (
    <Badge variant={priority === "high" ? "default" : "secondary"}>
      {priority === "high" ? "High priority" : "Low priority"}
    </Badge>
  );
}

function TaskCard({
  task,
  busy,
  onEdit,
  onComplete,
  onDefer,
  onDelete,
}: {
  task: Task;
  busy: boolean;
  onEdit: () => void;
  onComplete: () => void;
  onDefer: () => void;
  onDelete: () => void;
}) {
  const { state } = useStore();
  const today = todayInTimeZone(state.profile.preferences.timezone);
  const completedOn = task.completedAt
    ? todayInTimeZone(state.profile.preferences.timezone, new Date(task.completedAt))
    : null;
  const completed = task.status === "completed";
  const timing = completed
    ? completedOn ? `Completed ${formatShortDate(completedOn)}` : "Completed"
    : task.targetDate
      ? `${task.status === "deferred" ? "Deferred to" : "Planned for"} ${formatTaskDate(task.targetDate, today)}`
      : "No date chosen";

  return (
    <article className="rounded-xl border border-border bg-card p-3.5 sm:p-4" data-testid="task-card">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1.5">
          <div className="flex flex-wrap items-center gap-1.5">
            <Badge variant="secondary">{categoryLabels[task.category]}</Badge>
            <SourceBadge task={task} />
            <PriorityBadge priority={task.priority} />
            {task.lockedDate ? (
              <Badge variant="outline" className="gap-1">
                <Lock className="size-3" aria-hidden />
                Date locked
              </Badge>
            ) : null}
          </div>
          <h3 className={completed ? "text-sm font-medium text-muted-foreground line-through" : "text-base font-medium"}>
            {task.title}
          </h3>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              {completed ? <CircleCheck className="size-3.5" aria-hidden /> : <CalendarClock className="size-3.5" aria-hidden />}
              {timing}
            </span>
            {task.dueWindow ? (
              <span className="inline-flex items-center gap-1">
                <Clock3 className="size-3.5" aria-hidden />
                {task.dueWindow[0].toUpperCase() + task.dueWindow.slice(1)}
              </span>
            ) : null}
            {task.status === "deferred" && !task.targetDate ? <span>Needs a new time</span> : null}
          </div>
        </div>

        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              aria-label={`Actions for ${task.title}`}
              disabled={busy}
            >
              <MoreHorizontal aria-hidden />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end">
            {!completed ? (
              <>
                <DropdownMenuItem onSelect={onEdit}>
                  <Pencil aria-hidden />
                  Edit
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onComplete}>
                  <Check aria-hidden />
                  Complete
                </DropdownMenuItem>
                <DropdownMenuItem onSelect={onDefer} disabled={task.lockedDate}>
                  <CalendarPlus aria-hidden />
                  Change timing
                </DropdownMenuItem>
                <DropdownMenuSeparator />
              </>
            ) : null}
            <DropdownMenuItem variant="destructive" onSelect={onDelete}>
              <Trash2 aria-hidden />
              Delete
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {task.rationale ? (
        <details className="mt-3 text-xs text-muted-foreground">
          <summary className="inline-flex cursor-pointer items-center gap-1 font-medium text-foreground/80">
            <ChevronDown className="size-3" aria-hidden />
            Why this is here
          </summary>
          <p className="mt-1.5 leading-relaxed">{task.rationale}</p>
          {task.assumptions.length ? (
            <ul className="mt-1 list-disc space-y-0.5 pl-4">
              {task.assumptions.map(item => <li key={item}>{item}</li>)}
            </ul>
          ) : null}
        </details>
      ) : null}
    </article>
  );
}

function DeferDialog({
  task,
  open,
  onOpenChange,
  today,
}: {
  task: Task | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  today: string;
}) {
  const { dispatch } = useStore();
  const [date, setDate] = useState(task?.targetDate ?? addCalendarDays(today, 7));
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!task || !date || saving) return;
    setSaving(true);
    setError(null);
    const result = await dispatch({ type: "task.defer", taskId: task.id, targetDate: date });
    setSaving(false);
    if (result.ok) {
      toast.success("Timing updated");
      onOpenChange(false);
    } else {
      setError(result.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change timing</DialogTitle>
          <DialogDescription>
            Move “{task?.title}” to another day. This stays a flexible preference.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="defer-date">New target date</Label>
            <Input
              id="defer-date"
              type="date"
              min={today}
              value={date}
              onChange={event => setDate(event.target.value)}
              required
            />
          </div>
          <div className="flex flex-wrap gap-2">
            {[1, 7, 14].map(days => (
              <Button
                key={days}
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setDate(addCalendarDays(today, days))}
              >
                {days === 1 ? "Tomorrow" : `In ${days} days`}
              </Button>
            ))}
          </div>
          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || !date}>
              {saving ? "Saving…" : "Update timing"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

export function TaskList({
  tasks,
  title,
  description,
  emptyIcon,
  emptyTitle,
  emptyDescription,
  allowAdd = false,
  moreHref,
  limit,
  initialDate,
}: {
  tasks: Task[];
  title: string;
  description?: string;
  emptyIcon: LucideIcon;
  emptyTitle: string;
  emptyDescription: string;
  allowAdd?: boolean;
  moreHref?: string;
  limit?: number;
  initialDate?: string;
}) {
  const { status, state, dispatch } = useStore();
  const today = todayInTimeZone(state.profile.preferences.timezone);
  const [addOpen, setAddOpen] = useState(false);
  const [editTask, setEditTask] = useState<Task | null>(null);
  const [deferTask, setDeferTask] = useState<Task | null>(null);
  const [deleteTask, setDeleteTask] = useState<Task | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const visible = typeof limit === "number" ? tasks.slice(0, limit) : tasks;
  const hidden = tasks.length - visible.length;

  async function complete(task: Task) {
    setBusyId(task.id);
    const result = await dispatch({ type: "task.complete", taskId: task.id });
    setBusyId(null);
    if (result.ok) toast.success("Task completed");
  }

  async function remove(task: Task) {
    setBusyId(task.id);
    const result = await dispatch({ type: "task.delete", taskId: task.id });
    setBusyId(null);
    if (result.ok) {
      toast.success("Task deleted");
      setDeleteTask(null);
    }
  }

  return (
    <section className="space-y-3" aria-labelledby={`task-section-${title.replace(/\W+/g, "-").toLowerCase()}`}>
      <div className="flex flex-wrap items-end justify-between gap-2">
        <div className="space-y-0.5">
          <h2 id={`task-section-${title.replace(/\W+/g, "-").toLowerCase()}`} className="text-lg font-semibold">
            {title}
            {tasks.length ? <span className="ml-2 text-sm font-normal text-muted-foreground">{tasks.length}</span> : null}
          </h2>
          {description ? <p className="text-sm text-muted-foreground">{description}</p> : null}
        </div>
        <div className="flex items-center gap-2">
          {moreHref && hidden > 0 ? (
            <Button asChild variant="ghost" size="sm">
              <Link href={moreHref}>View all</Link>
            </Button>
          ) : null}
          {allowAdd ? (
            <Button type="button" variant="outline" size="sm" onClick={() => setAddOpen(true)} disabled={status !== "ready"}>
              <CalendarPlus aria-hidden />
              Add task
            </Button>
          ) : null}
        </div>
      </div>

      {visible.length ? (
        <div className="space-y-2.5">
          {visible.map(task => (
            <TaskCard
              key={task.id}
              task={task}
              busy={busyId === task.id}
              onEdit={() => setEditTask(task)}
              onComplete={() => void complete(task)}
              onDefer={() => setDeferTask(task)}
              onDelete={() => setDeleteTask(task)}
            />
          ))}
        </div>
      ) : (
        <EmptyState
          icon={emptyIcon}
          title={emptyTitle}
          description={emptyDescription}
          action={allowAdd ? (
            <Button type="button" variant="outline" onClick={() => setAddOpen(true)} disabled={status !== "ready"}>
              <CalendarPlus aria-hidden />
              Add a task
            </Button>
          ) : undefined}
        />
      )}

      {addOpen ? (
        <TaskDialog
          key={`new-task-${initialDate ?? "none"}`}
          open
          initialDate={initialDate}
          onOpenChange={open => { if (!open) setAddOpen(false); }}
        />
      ) : null}
      {editTask ? (
        <TaskDialog
          key={`edit-${editTask.id}-${editTask.updatedAt}`}
          open
          initial={editTask}
          onOpenChange={open => { if (!open) setEditTask(null); }}
        />
      ) : null}
      {deferTask ? (
        <DeferDialog
          key={`defer-${deferTask.id}-${deferTask.targetDate ?? "none"}`}
          task={deferTask}
          open
          today={today}
          onOpenChange={open => { if (!open) setDeferTask(null); }}
        />
      ) : null}

      <AlertDialog open={Boolean(deleteTask)} onOpenChange={open => { if (!open) setDeleteTask(null); }}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete this task?</AlertDialogTitle>
            <AlertDialogDescription>
              “{deleteTask?.title}” will be removed from this browser. Completed work stays in history unless deleted here.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep task</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => { if (deleteTask) void remove(deleteTask); }}
              className="bg-destructive/10 text-destructive hover:bg-destructive/20"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}
