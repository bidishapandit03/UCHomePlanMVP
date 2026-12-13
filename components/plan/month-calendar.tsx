"use client";

import { ChevronLeft, ChevronRight, CalendarDays } from "lucide-react";
import { useState } from "react";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { categoryLabels } from "@/lib/catalog/labels";
import { todayInTimeZone } from "@/lib/domain/dates";
import type { Task } from "@/lib/domain/schemas";
import {
  currentMonth,
  formatMonth,
  formatShortDate,
  monthCells,
  shiftMonth,
  weekdayLabels,
} from "@/lib/plan/format";
import { useStore } from "@/lib/store/store-provider";

import { TaskList } from "./task-list";

export function MonthCalendar() {
  const { status, state } = useStore();
  const today = todayInTimeZone(state.profile.preferences.timezone);
  const dated = state.tasks.filter(task =>
    task.status !== "completed" && task.targetDate !== null);
  const unscheduled = state.tasks.filter(task =>
    task.status !== "completed" && task.targetDate === null);
  const byDate = new Map<string, Task[]>();
  for (const task of dated) {
    const key = task.targetDate!;
    byDate.set(key, [...(byDate.get(key) ?? []), task]);
  }
  const firstIn = (value: string) => {
    if (value === currentMonth(today) && byDate.has(today)) return today;
    return [...dated]
      .map(task => task.targetDate!)
      .filter(date => date.startsWith(value))
      .sort()[0] ?? (value === currentMonth(today) ? today : `${value}-01`);
  };
  const [month, setMonth] = useState(() => currentMonth(today));
  const [selected, setSelected] = useState(() => firstIn(currentMonth(today)));
  const cells = monthCells(month);
  const selectedTasks = byDate.get(selected) ?? [];
  const monthCount = dated.filter(task => task.targetDate!.startsWith(month)).length;

  if (status === "loading") {
    return <p className="text-sm text-muted-foreground">Loading calendar…</p>;
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-semibold">{formatMonth(month)}</h2>
          <p className="text-sm text-muted-foreground">
            {monthCount ? `${monthCount} accepted ${monthCount === 1 ? "date" : "dates"} this month` : "No accepted dates this month"}
          </p>
        </div>
        <div className="flex items-center gap-1.5">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Previous month"
            onClick={() => {
              const next = shiftMonth(month, -1);
              setMonth(next);
              setSelected(firstIn(next));
            }}
          >
            <ChevronLeft aria-hidden />
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setMonth(currentMonth(today));
              setSelected(today);
            }}
          >
            Today
          </Button>
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            aria-label="Next month"
            onClick={() => {
              const next = shiftMonth(month, 1);
              setMonth(next);
              setSelected(firstIn(next));
            }}
          >
            <ChevronRight aria-hidden />
          </Button>
        </div>
      </div>

      <div className="rounded-xl border border-border p-2 sm:p-3">
        <div className="grid grid-cols-7 gap-1 pb-1" aria-hidden>
          {weekdayLabels.map(day => (
            <span key={day} className="py-1 text-center text-[11px] font-medium text-muted-foreground">
              {day}
            </span>
          ))}
        </div>
        <div className="grid grid-cols-7 gap-1" role="group" aria-label={`Calendar for ${formatMonth(month)}`}>
          {cells.map(cell => {
            const count = byDate.get(cell.date)?.length ?? 0;
            const isToday = cell.date === today;
            const isSelected = cell.date === selected;
            return (
              <button
                key={cell.date}
                type="button"
                aria-pressed={isSelected}
                aria-label={`${formatShortDate(cell.date)}${count ? `, ${count} ${count === 1 ? "task" : "tasks"}` : ", no tasks"}`}
                onClick={() => setSelected(cell.date)}
                className={[
                  "flex min-h-12 flex-col items-center justify-center gap-1 rounded-lg border px-0.5 py-1.5 text-xs transition-colors sm:min-h-16",
                  isSelected
                    ? "border-primary bg-primary text-primary-foreground"
                    : "border-transparent hover:bg-muted",
                  cell.inMonth ? "" : "text-muted-foreground/50",
                  isToday && !isSelected ? "border-primary/40 bg-accent" : "",
                ].join(" ")}
              >
                <span className={isToday ? "font-semibold" : ""}>{cell.day}</span>
                <span className="flex h-1.5 items-center gap-0.5" aria-hidden>
                  {Array.from({ length: Math.min(count, 3) }, (_, index) => (
                    <span
                      key={index}
                      className={isSelected ? "size-1.5 rounded-full bg-primary-foreground" : "size-1.5 rounded-full bg-primary"}
                    />
                  ))}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <Badge variant="outline">{formatShortDate(selected)}</Badge>
        <span className="text-sm text-muted-foreground">
          {selectedTasks.length ? `${selectedTasks.length} accepted ${selectedTasks.length === 1 ? "task" : "tasks"}` : "No accepted tasks on this day"}
        </span>
      </div>

      <TaskList
        tasks={selectedTasks}
        title="Tasks on this day"
        emptyIcon={CalendarDays}
        emptyTitle="Nothing on this day"
        emptyDescription="An open day is fine. Add a task only if it is useful."
        allowAdd
        initialDate={selected}
        limit={6}
      />

      {unscheduled.length ? (
        <div className="space-y-2">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold">No date yet</h3>
            <span className="text-xs text-muted-foreground">{unscheduled.length}</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {unscheduled.slice(0, 8).map(task => (
              <Badge key={task.id} variant="secondary">
                {categoryLabels[task.category]}: {task.title}
              </Badge>
            ))}
          </div>
        </div>
      ) : null}
    </div>
  );
}
