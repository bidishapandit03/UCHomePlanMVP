"use client";

import {
  CalendarClock,
  Check,
  CircleHelp,
  Pencil,
  Sparkles,
  X,
} from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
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
import type {
  AddTaskAction,
  ProposalAction,
  UpdateTaskAction,
} from "@/lib/domain/schemas";
import type { RestoredProposal } from "@/lib/domain/proposals";
import { formatTaskDate } from "@/lib/plan/format";
import { useStore } from "@/lib/store/store-provider";
import type { AiMode } from "@/lib/site";

import { ModeBadge } from "@/components/shell/mode-badge";

const operationLabels = {
  onboard: "Home setup",
  generate_plan: "Maintenance plan",
  capture_task: "Captured request",
  replan: "Date changes",
} as const;

function contextLabels(
  refs: string[],
  state: ReturnType<typeof useStore>["state"],
): string[] {
  const labels = refs.map(ref => {
    if (ref === "input") return "Your description";
    if (ref === "profile") return "Home profile";
    const asset = state.assets.find(item => item.id === ref);
    if (asset) return asset.label;
    const task = state.tasks.find(item => item.id === ref);
    if (task) return task.title;
    const entry = state.history.find(item => item.id === ref);
    if (entry) return entry.label;
    const room = state.profile.rooms.find(item => item.id === ref);
    if (room) return room.name;
    return null;
  }).filter((label): label is string => Boolean(label));
  return [...new Set(labels)];
}

function ActionBody({ proposal, action }: { proposal: RestoredProposal; action: ProposalAction }) {
  const { state } = useStore();
  const today = todayInTimeZone(state.profile.preferences.timezone);
  if (action.type === "add_task") {
    const asset = action.task.assetId
      ? state.assets.find(item => item.id === action.task.assetId)
      : null;
    return (
      <div className="min-w-0 space-y-2">
        <div className="flex flex-wrap items-center gap-1.5">
          <Badge variant="secondary">{categoryOptions.find(([value]) => value === action.task.category)?.[1]}</Badge>
          {action.task.priority !== "medium" ? (
            <Badge variant={action.task.priority === "high" ? "default" : "outline"}>
              {action.task.priority === "high" ? "High priority" : "Low priority"}
            </Badge>
          ) : null}
          {action.task.dueWindow ? <Badge variant="outline">{action.task.dueWindow}</Badge> : null}
        </div>
        <h3 className="text-base font-medium">{action.task.title}</h3>
        <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock className="size-3.5" aria-hidden />
          {action.task.targetDate
            ? `Suggested for ${formatTaskDate(action.task.targetDate, today)}`
            : "Flexible — choose a date only if useful"}
          {asset ? ` · ${asset.label}` : ""}
        </p>
        <p className="text-sm leading-relaxed text-foreground/80">{action.rationale}</p>
        <ContextAndAssumptions proposal={proposal} action={action} />
      </div>
    );
  }

  if (action.type === "update_task") {
    const task = state.tasks.find(item => item.id === action.taskId);
    return (
      <div className="min-w-0 space-y-2">
        <Badge variant="secondary">Date change</Badge>
        <h3 className="text-base font-medium">{task?.title ?? "Saved task"}</h3>
        <p className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <CalendarClock className="size-3.5" aria-hidden />
          {action.previousTargetDate ? formatTaskDate(action.previousTargetDate, today) : "No date"}
          <span aria-hidden>→</span>
          {action.patch.targetDate ? formatTaskDate(action.patch.targetDate, today) : "No date"}
        </p>
        <p className="text-sm leading-relaxed text-foreground/80">{action.rationale}</p>
        <ContextAndAssumptions proposal={proposal} action={action} />
      </div>
    );
  }

  return (
    <div className="space-y-2">
      <h3 className="text-base font-medium">Review this in home setup</h3>
      <p className="text-sm text-muted-foreground">
        This suggestion is not a task. Nothing will be saved from here.
      </p>
    </div>
  );
}

function ContextAndAssumptions({ proposal, action }: { proposal: RestoredProposal; action: ProposalAction }) {
  const { state } = useStore();
  const context = contextLabels(action.contextRefs, state);
  return (
    <>
      <div className="flex flex-wrap gap-1.5">
        {context.map(label => (
          <Badge key={label} variant="outline" className="font-normal">
            {label}
          </Badge>
        ))}
        {proposal.proposal.mode === "demo" ? (
          <Badge variant="outline" className="font-normal">Synthetic example</Badge>
        ) : null}
      </div>
      {action.assumptions.length ? (
        <details className="text-xs text-muted-foreground">
          <summary className="cursor-pointer font-medium text-foreground/80">Assumptions</summary>
          <ul className="mt-1 list-disc space-y-0.5 pl-4">
            {action.assumptions.map(item => <li key={item}>{item}</li>)}
          </ul>
        </details>
      ) : null}
      {proposal.blockedActions[action.actionId] ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-destructive">
          {proposal.blockedActions[action.actionId].message}
        </p>
      ) : null}
    </>
  );
}

function SuggestionEditDialog({
  proposal,
  action,
  open,
  onOpenChange,
}: {
  proposal: RestoredProposal;
  action: AddTaskAction | UpdateTaskAction;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { state, editProposalAction } = useStore();
  const today = todayInTimeZone(state.profile.preferences.timezone);
  const [title, setTitle] = useState(action.type === "add_task" ? action.task.title : "");
  const [category, setCategory] = useState(action.type === "add_task" ? action.task.category : "other");
  const [assetId, setAssetId] = useState(action.type === "add_task" ? action.task.assetId ?? "" : "");
  const [date, setDate] = useState(action.type === "add_task"
    ? action.task.targetDate ?? ""
    : action.patch.targetDate ?? "");
  const [dueWindow, setDueWindow] = useState(action.type === "add_task" ? action.task.dueWindow ?? "" : "");
  const [priority, setPriority] = useState(action.type === "add_task" ? action.task.priority : "medium");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (saving) return;
    const next: ProposalAction = action.type === "add_task"
      ? {
          ...action,
          task: {
            ...action.task,
            title: title.trim(),
            category: category as AddTaskAction["task"]["category"],
            assetId: assetId || null,
            targetDate: date || null,
            dueWindow: (dueWindow || null) as AddTaskAction["task"]["dueWindow"],
            priority: priority as AddTaskAction["task"]["priority"],
          },
        }
      : { ...action, patch: { ...action.patch, targetDate: date || null } };
    setSaving(true);
    setError(null);
    const result = await editProposalAction(proposal.proposal.proposalId, action.actionId, next);
    setSaving(false);
    if (result.ok) {
      toast.success("Suggestion updated");
      onOpenChange(false);
    } else {
      setError(result.message);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Edit suggestion</DialogTitle>
          <DialogDescription>
            This only changes the proposal in this tab. You still choose whether to accept it.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={submit} className="space-y-4">
          {action.type === "add_task" ? (
            <>
              <div className="space-y-1.5">
                <Label htmlFor="suggestion-title">Task</Label>
                <Input
                  id="suggestion-title"
                  value={title}
                  maxLength={120}
                  onChange={event => setTitle(event.target.value)}
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="suggestion-category">Category</Label>
                  <Select value={category} onValueChange={value => setCategory(value as AddTaskAction["task"]["category"])}>
                    <SelectTrigger id="suggestion-category" className="w-full">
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
                  <Label htmlFor="suggestion-asset">Appliance (optional)</Label>
                  <Select value={assetId || "none"} onValueChange={value => setAssetId(value === "none" ? "" : value)}>
                    <SelectTrigger id="suggestion-asset" className="w-full">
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
                  <Label htmlFor="suggestion-date">Date (optional)</Label>
                  <Input
                    id="suggestion-date"
                    type="date"
                    min={today}
                    value={date}
                    onChange={event => setDate(event.target.value)}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="suggestion-window">Time of day</Label>
                  <Select value={dueWindow || "any"} onValueChange={value => setDueWindow(value === "any" ? "" : value)}>
                    <SelectTrigger id="suggestion-window" className="w-full">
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
                <Label htmlFor="suggestion-priority">Priority</Label>
                <Select value={priority} onValueChange={value => setPriority(value as AddTaskAction["task"]["priority"])}>
                  <SelectTrigger id="suggestion-priority" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="low">Low</SelectItem>
                    <SelectItem value="medium">Medium</SelectItem>
                    <SelectItem value="high">High</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </>
          ) : (
            <div className="space-y-1.5">
              <Label htmlFor="suggestion-date">New date (optional)</Label>
              <Input
                id="suggestion-date"
                type="date"
                min={today}
                value={date}
                onChange={event => setDate(event.target.value)}
              />
              <p className="text-xs text-muted-foreground">Locked dates stay protected and cannot be changed here.</p>
            </div>
          )}
          {error ? (
            <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
              {error}
            </p>
          ) : null}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)} disabled={saving}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving || (action.type === "add_task" && title.trim().length < 2)}>
              {saving ? "Saving…" : "Save suggestion"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function SuggestionCard({
  proposal,
  action,
  mode,
  disabled,
  onAccept,
  onDismiss,
  onEdit,
}: {
  proposal: RestoredProposal;
  action: ProposalAction;
  mode: AiMode;
  disabled: boolean;
  onAccept: () => void;
  onDismiss: () => void;
  onEdit: () => void;
}) {
  const blocked = proposal.blockedActions[action.actionId];
  const editable = action.type === "add_task" || action.type === "update_task";
  return (
    <div className="rounded-xl border border-border bg-background p-3.5" data-testid="suggestion-card">
      <div className="flex items-start justify-between gap-3">
        <ActionBody proposal={proposal} action={action} />
        <ModeBadge mode={mode} className="shrink-0" />
      </div>
      <div className="mt-3 flex flex-col gap-2 border-t border-border pt-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-xs text-muted-foreground">Nothing changes until you accept this card.</p>
        <div className="flex flex-wrap gap-2">
          <Button type="button" size="sm" onClick={onAccept} disabled={disabled || Boolean(blocked)}>
            <Check aria-hidden />
            Accept
          </Button>
          <Button type="button" size="sm" variant="outline" onClick={onEdit} disabled={!editable || disabled || Boolean(blocked)}>
            <Pencil aria-hidden />
            Edit
          </Button>
          <Button type="button" size="sm" variant="ghost" onClick={onDismiss} disabled={disabled || Boolean(blocked)}>
            <X aria-hidden />
            Dismiss
          </Button>
        </div>
      </div>
    </div>
  );
}

export function SuggestionList({ mode }: { mode: AiMode }) {
  const {
    proposals,
    status,
    acceptProposal,
    dismissProposal,
  } = useStore();
  const [busy, setBusy] = useState<string | null>(null);
  const [edit, setEdit] = useState<{ proposal: RestoredProposal; action: AddTaskAction | UpdateTaskAction } | null>(null);
  const active = proposals.filter(item => item.operation !== "onboard");

  async function accept(proposal: RestoredProposal, action: ProposalAction) {
    if (busy) return;
    setBusy(action.actionId);
    const result = await acceptProposal(proposal.proposal.proposalId, action.actionId);
    setBusy(null);
    if (result.ok) toast.success(action.type === "update_task" ? "Date updated" : "Added to your plan");
  }

  async function dismiss(proposal: RestoredProposal, action: ProposalAction) {
    if (busy) return;
    setBusy(action.actionId);
    const result = await dismissProposal(proposal.proposal.proposalId, action.actionId);
    setBusy(null);
    if (result.ok) toast.success("Suggestion dismissed");
  }

  if (!active.length) return null;

  return (
    <section className="space-y-3" aria-labelledby="ai-suggestions-heading">
      <div className="space-y-1">
        <h2 id="ai-suggestions-heading" className="flex items-center gap-2 text-lg font-semibold">
          <Sparkles className="size-4 text-primary" aria-hidden />
          AI suggestions
        </h2>
        <p className="text-sm text-muted-foreground">
          Separate from your plan. Review each source, reason and assumption before you keep it.
        </p>
      </div>

      {active.map(item => {
        const blockedCount = Object.keys(item.blockedActions).length;
        return (
          <Card key={item.proposal.proposalId} className="bg-ai-soft ring-0">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>{operationLabels[item.operation]}</CardTitle>
                <ModeBadge mode={mode} />
                {item.stale ? <Badge variant="outline">Rebased to your latest home</Badge> : null}
                {blockedCount ? <Badge variant="destructive">{blockedCount} needs refresh</Badge> : null}
              </div>
              <CardDescription>{item.proposal.summary}</CardDescription>
              {item.proposal.questions.length ? (
                <div className="mt-2 rounded-lg border border-border bg-background/80 px-3 py-2 text-sm">
                  <p className="flex items-center gap-2 font-medium">
                    <CircleHelp className="size-4 text-primary" aria-hidden />
                    A few details are unknown
                  </p>
                  <ul className="mt-1.5 list-disc space-y-1 pl-6 text-muted-foreground">
                    {item.proposal.questions.map(question => <li key={question}>{question}</li>)}
                  </ul>
                </div>
              ) : null}
            </CardHeader>
            <CardContent className="space-y-2.5">
              {item.proposal.actions.map(action => (
                <SuggestionCard
                  key={action.actionId}
                  proposal={item}
                  action={action}
                  mode={mode}
                  disabled={status !== "ready" || Boolean(busy)}
                  onAccept={() => void accept(item, action)}
                  onDismiss={() => void dismiss(item, action)}
                  onEdit={() => {
                    if (action.type === "add_task" || action.type === "update_task") {
                      setEdit({ proposal: item, action });
                    }
                  }}
                />
              ))}
            </CardContent>
          </Card>
        );
      })}

      {edit ? (
        <SuggestionEditDialog
          key={`${edit.action.actionId}-${edit.proposal.proposal.updatedAt}`}
          proposal={edit.proposal}
          action={edit.action}
          open
          onOpenChange={open => { if (!open) setEdit(null); }}
        />
      ) : null}
    </section>
  );
}
