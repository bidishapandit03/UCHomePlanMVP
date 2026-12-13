"use client";

import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { categoryOptions } from "@/lib/catalog/labels";
import { todayInTimeZone } from "@/lib/domain/dates";
import type { Task } from "@/lib/domain/schemas";
import { useStore } from "@/lib/store/store-provider";

export function TaskDialog({
  open,
  onOpenChange,
  initial,
  initialDate,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial?: Task | null;
  initialDate?: string | null;
}) {
  const { status, state, dispatch } = useStore();
  const [title, setTitle] = useState(initial?.title ?? "");
  const [category, setCategory] = useState(initial?.category ?? "other");
  const [assetId, setAssetId] = useState(initial?.assetId ?? "");
  const [targetDate, setTargetDate] = useState(initial?.targetDate ?? initialDate ?? "");
  const [dueWindow, setDueWindow] = useState(initial?.dueWindow ?? "");
  const [priority, setPriority] = useState(initial?.priority ?? "medium");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const today = todayInTimeZone(state.profile.preferences.timezone);
  const locked = Boolean(initial?.lockedDate);
  const disabled = status !== "ready" || saving;

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (disabled) return;
    const cleanTitle = title.trim();
    if (cleanTitle.length < 2) {
      setError("Give this task a short name.");
      return;
    }
    setSaving(true);
    setError(null);
    const patch = {
      title: cleanTitle,
      category: category as Task["category"],
      assetId: assetId || null,
      targetDate: targetDate || null,
      dueWindow: (dueWindow || null) as Task["dueWindow"],
      priority: priority as Task["priority"],
    };
    const result = initial
      ? await dispatch({ type: "task.update", taskId: initial.id, patch })
      : await dispatch({ type: "task.add", task: patch });
    setSaving(false);
    if (result.ok) {
      toast.success(initial ? "Task updated" : "Task added");
      onOpenChange(false);
    } else {
      setError(result.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>{initial ? "Edit task" : "Add a task"}</DialogTitle>
          <DialogDescription>
            A target date is optional. Dates are gentle scheduling choices, not service deadlines.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          <div className="space-y-1.5">
            <Label htmlFor="task-title">Task</Label>
            <Input
              id="task-title"
              value={title}
              maxLength={120}
              autoFocus
              placeholder="Clean the balcony before guests"
              disabled={disabled}
              onChange={event => setTitle(event.target.value)}
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-category">Category</Label>
              <Select value={category} onValueChange={value => setCategory(value as Task["category"])} disabled={disabled}>
                <SelectTrigger id="task-category" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {categoryOptions.map(([value, label]) => (
                    <SelectItem key={value} value={value}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-asset">Appliance (optional)</Label>
              <Select
                value={assetId || "none"}
                onValueChange={value => setAssetId(value === "none" ? "" : value)}
                disabled={disabled}
              >
                <SelectTrigger id="task-asset" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">No appliance</SelectItem>
                  {state.assets.map(asset => (
                    <SelectItem key={asset.id} value={asset.id}>{asset.label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-1.5">
              <Label htmlFor="task-date">Target date (optional)</Label>
              <Input
                id="task-date"
                type="date"
                min={locked ? undefined : today}
                value={targetDate}
                disabled={disabled || locked}
                onChange={event => setTargetDate(event.target.value)}
              />
              {locked ? (
                <p className="text-xs text-muted-foreground">
                  This date is locked. Unlock it before choosing another day.
                </p>
              ) : null}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="task-window">Time of day (optional)</Label>
              <Select
                value={dueWindow || "any"}
                onValueChange={value => setDueWindow(value === "any" ? "" : value)}
                disabled={disabled}
              >
                <SelectTrigger id="task-window" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="any">Any time</SelectItem>
                  <SelectItem value="morning">Morning</SelectItem>
                  <SelectItem value="afternoon">Afternoon</SelectItem>
                  <SelectItem value="evening">Evening</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <div className="space-y-1.5">
            <Label htmlFor="task-priority">Priority</Label>
            <Select value={priority} onValueChange={value => setPriority(value as Task["priority"])} disabled={disabled}>
              <SelectTrigger id="task-priority" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="low">Low</SelectItem>
                <SelectItem value="medium">Medium</SelectItem>
                <SelectItem value="high">High</SelectItem>
              </SelectContent>
            </Select>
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
            <Button type="submit" disabled={disabled}>
              {saving ? "Saving…" : initial ? "Save changes" : "Add task"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
