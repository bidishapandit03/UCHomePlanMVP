"use client";

import {
  Boxes,
  Database,
  Download,
  History,
  RotateCcw,
  Sparkles,
  Waypoints,
} from "lucide-react";

import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { useStore } from "@/lib/store/store-provider";

const dateFormatter = new Intl.DateTimeFormat("en-IN", {
  dateStyle: "medium",
  timeStyle: "short",
});

export function LocalDataPanel() {
  const { status, state, proposals, sessionAvailable, loadSample, resetLocalData } = useStore();

  if (status === "loading") {
    return (
      <Card aria-busy="true" data-testid="local-data-panel">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {Array.from({ length: 4 }).map((_, index) => (
              <Skeleton key={index} className="h-20 rounded-xl" />
            ))}
          </div>
          <Skeleton className="h-10 w-full rounded-xl" />
        </CardContent>
      </Card>
    );
  }

  const completedTasks = state.tasks.filter(
    (task) => task.status === "completed",
  ).length;
  const isDemo =
    state.tasks.some((task) => task.source === "demo") ||
    state.history.some((entry) => entry.source === "demo");

  const summary = [
    {
      icon: Waypoints,
      label: "Rooms",
      value: state.profile.rooms.length,
    },
    { icon: Boxes, label: "Assets", value: state.assets.length },
    { icon: History, label: "History", value: state.history.length },
    {
      icon: Sparkles,
      label: "Tasks",
      value: `${state.tasks.length - completedTasks} open`,
    },
  ];

  const statusCopy =
    status === "unavailable"
      ? "Storage is unavailable. Changes stay in this tab only."
      : status === "recovered"
        ? "Saved data could not be opened. It is preserved until you explicitly reset it."
        : "Saved in this browser. Data does not sync across devices.";

  function exportData() {
    const blob = new Blob([JSON.stringify(state, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "uc-homeplan-home.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  return (
    <Card data-testid="local-data-panel">
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <Database className="size-4 text-primary" aria-hidden />
            {state.profile.homeType ?? "Your household"}
          </CardTitle>
          {isDemo ? (
            <Badge variant="outline" data-testid="demo-badge">
              Sample data
            </Badge>
          ) : null}
          <Badge
            variant={status === "unavailable" ? "destructive" : "secondary"}
            data-testid="store-status"
          >
            {status === "unavailable"
              ? "Storage unavailable"
              : status === "recovered"
                ? "Recovery needed"
                : "On this device"}
          </Badge>
        </div>
        <CardDescription aria-live="polite">{statusCopy}</CardDescription>
        {!sessionAvailable && status === "ready" && (
          <p role="status">Pending suggestions may not survive a refresh.</p>
        )}
        {proposals.some(item => item.stale) && (
          <p role="status">Your home changed. Refresh stale suggestions before approval.</p>
        )}
      </CardHeader>

      <CardContent className="space-y-5">
        <div
          className="grid grid-cols-2 gap-3 sm:grid-cols-4"
          data-testid="local-data-summary"
        >
          {summary.map((item) => (
            <div
              key={item.label}
              className="rounded-xl border border-border bg-muted/40 p-3"
            >
              <item.icon
                className="size-4 text-muted-foreground"
                aria-hidden
              />
              <p className="mt-2 text-lg font-semibold tabular-nums">
                {item.value}
              </p>
              <p className="text-xs text-muted-foreground">{item.label}</p>
            </div>
          ))}
        </div>

        <details>
          <summary className="cursor-pointer py-3 font-medium">Storage details</summary>
          <dl className="grid gap-2 text-sm sm:grid-cols-2">
          <div className="rounded-lg border border-border px-3 py-2">
            <dt className="text-xs text-muted-foreground">Revision</dt>
            <dd className="font-medium tabular-nums">{state.revision}</dd>
          </div>
          <div className="rounded-lg border border-border px-3 py-2">
            <dt className="text-xs text-muted-foreground">Completed tasks</dt>
            <dd className="font-medium tabular-nums">{completedTasks}</dd>
          </div>
          <div className="rounded-lg border border-border px-3 py-2">
            <dt className="text-xs text-muted-foreground">Last updated</dt>
            <dd className="font-medium">
              <time dateTime={state.updatedAt}>
                {dateFormatter.format(new Date(state.updatedAt))}
              </time>
            </dd>
          </div>
          <div className="rounded-lg border border-border px-3 py-2">
            <dt className="text-xs text-muted-foreground">
              Pending suggestions
            </dt>
            <dd className="font-medium tabular-nums">
              {proposals.length}{" "}
              <span className="font-normal text-muted-foreground">
                (this tab)
              </span>
            </dd>
          </div>
          </dl>
        </details>

        <div className="flex flex-col gap-2 sm:flex-row">
          <Button
            type="button"
            variant="outline"
            disabled={status === "recovered"}
            onClick={() => {
              if ((state.revision > 0 || state.profile.homeType || state.profile.rooms.length ||
                  state.assets.length || state.history.length || state.tasks.length || proposals.length) &&
                  !window.confirm("Replace this home and its pending suggestions with sample data? This cannot be undone.")) return;
              void loadSample();
            }}
            data-testid="load-sample"
          >
            <Sparkles aria-hidden />
            Load sample home
          </Button>

          <Button
            type="button"
            variant="outline"
            disabled={status !== "ready" && status !== "recovered"}
            onClick={exportData}
            data-testid="export-data"
          >
            <Download aria-hidden />
            Export data
          </Button>

          <AlertDialog key={`${state.householdId}:${state.revision}`}>
            <AlertDialogTrigger asChild>
              <Button
                type="button"
                variant="destructive"
                disabled={status === "unavailable"}
                data-testid="reset-data"
              >
                <RotateCcw aria-hidden />
                Reset local data
              </Button>
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>Reset local data?</AlertDialogTitle>
                <AlertDialogDescription>
                  This removes the saved home profile, assets, history, tasks,
                  dismissals and pending suggestions from this browser. It
                  cannot be undone.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Keep my data</AlertDialogCancel>
                <AlertDialogAction
                  variant="destructive"
                  onClick={resetLocalData}
                  data-testid="reset-confirm"
                >
                  Reset everything
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>

        <p className="text-xs leading-relaxed text-muted-foreground">
          Sample data is synthetic and clearly labelled. Replace or reset it at
          any time. Pending AI suggestions never save as approved tasks until
          you approve an individual action.
        </p>
      </CardContent>
    </Card>
  );
}
