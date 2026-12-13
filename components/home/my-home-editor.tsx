"use client";

import { useState, type FormEvent, type ReactNode } from "react";
import {
  Boxes,
  CalendarPlus,
  Check,
  House,
  Loader2,
  Pencil,
  Plus,
  ShieldCheck,
  SlidersHorizontal,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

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
import { Skeleton } from "@/components/ui/skeleton";
import { categoryLabels, categoryOptions, dayOptions } from "@/lib/catalog/labels";
import { todayInTimeZone } from "@/lib/domain/dates";
import type {
  Asset,
  AssetDraft,
  DayOfWeek,
  HistoryDraft,
  MaintenanceCategory,
  Room,
} from "@/lib/domain/schemas";
import { useStore } from "@/lib/store/store-provider";

function RemoveDialog({
  title,
  description,
  action,
  children,
}: {
  title: string;
  description: string;
  action: ReactNode;
  children: ReactNode;
}) {
  return (
    <AlertDialog>
      <AlertDialogTrigger asChild>{children}</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep it</AlertDialogCancel>
          <AlertDialogAction variant="destructive" asChild>
            {action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function AssetDialog({
  open,
  onOpenChange,
  initial,
  rooms,
  today,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: Asset | null;
  rooms: Room[];
  today: string;
  onSubmit: (draft: AssetDraft) => Promise<{ ok: boolean; message?: string }>;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [category, setCategory] = useState<MaintenanceCategory>(initial?.category ?? "other");
  const [roomId, setRoomId] = useState(initial?.roomId ?? "");
  const [lastServicedOn, setLastServicedOn] = useState(initial?.lastServicedOn ?? "");
  const [modelNickname, setModelNickname] = useState(initial?.modelNickname ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!label.trim()) {
      setError("Add a short name for this appliance");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await onSubmit({
      category,
      label: label.trim(),
      roomId: roomId || null,
      lastServicedOn: lastServicedOn || null,
      modelNickname: modelNickname.trim() || null,
    });
    setSaving(false);
    if (result.ok) onOpenChange(false);
    else setError(result.message ?? "The appliance could not be saved");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{initial ? "Edit appliance" : "Add appliance"}</DialogTitle>
            <DialogDescription>
              Leave the service date empty when you are unsure. Nothing is guessed.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 grid gap-3 sm:grid-cols-2">
            <div className="space-y-1 sm:col-span-2">
              <Label htmlFor="asset-name">Name</Label>
              <Input
                id="asset-name"
                value={label}
                maxLength={80}
                placeholder="Bedroom AC"
                onChange={event => setLabel(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="asset-category">Category</Label>
              <select
                id="asset-category"
                value={category}
                onChange={event => setCategory(event.target.value as MaintenanceCategory)}
                className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                {categoryOptions.map(([value, text]) => (
                  <option key={value} value={value}>{text}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="asset-room">Room (optional)</Label>
              <select
                id="asset-room"
                value={roomId}
                onChange={event => setRoomId(event.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">Not specified</option>
                {rooms.map(room => <option key={room.id} value={room.id}>{room.name}</option>)}
              </select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="asset-serviced">Last serviced (optional)</Label>
              <Input
                id="asset-serviced"
                type="date"
                max={today}
                value={lastServicedOn}
                onChange={event => setLastServicedOn(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="asset-model">Model nickname (optional)</Label>
              <Input
                id="asset-model"
                value={modelNickname}
                maxLength={80}
                placeholder="Living room unit"
                onChange={event => setModelNickname(event.target.value)}
              />
            </div>
            {error ? <p role="alert" className="text-sm text-destructive sm:col-span-2">{error}</p> : null}
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {initial ? "Save changes" : "Add appliance"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function HistoryDialog({
  open,
  onOpenChange,
  initial,
  assets,
  today,
  onSubmit,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  initial: { id: string; label: string; completedOn: string; assetId: string | null } | null;
  assets: Asset[];
  today: string;
  onSubmit: (entry: HistoryDraft) => Promise<{ ok: boolean; message?: string }>;
}) {
  const [label, setLabel] = useState(initial?.label ?? "");
  const [completedOn, setCompletedOn] = useState(initial?.completedOn ?? "");
  const [assetId, setAssetId] = useState(initial?.assetId ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!label.trim()) {
      setError("Add a short description of the work");
      return;
    }
    if (!completedOn) {
      setError("Add the date the work was done");
      return;
    }
    setSaving(true);
    setError(null);
    const result = await onSubmit({
      label: label.trim(),
      completedOn,
      assetId: assetId || null,
    });
    setSaving(false);
    if (result.ok) onOpenChange(false);
    else setError(result.message ?? "The history entry could not be saved");
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <form onSubmit={submit}>
          <DialogHeader>
            <DialogTitle>{initial ? "Edit past maintenance" : "Log past maintenance"}</DialogTitle>
            <DialogDescription>
              Past work is context only. It never claims a UC booking.
            </DialogDescription>
          </DialogHeader>
          <div className="mt-4 space-y-3">
            <div className="space-y-1">
              <Label htmlFor="history-name">Work</Label>
              <Input
                id="history-name"
                value={label}
                maxLength={120}
                placeholder="AC service"
                onChange={event => setLabel(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="history-date">Date</Label>
              <Input
                id="history-date"
                type="date"
                max={today}
                value={completedOn}
                onChange={event => setCompletedOn(event.target.value)}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="history-asset">Appliance (optional)</Label>
              <select
                id="history-asset"
                value={assetId}
                onChange={event => setAssetId(event.target.value)}
                className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
              >
                <option value="">Not linked</option>
                {assets.map(asset => <option key={asset.id} value={asset.id}>{asset.label}</option>)}
              </select>
            </div>
            {error ? <p role="alert" className="text-sm text-destructive">{error}</p> : null}
          </div>
          <DialogFooter className="mt-4">
            <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? <Loader2 className="animate-spin" aria-hidden /> : null}
              {initial ? "Save changes" : "Log maintenance"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ProfileCard({ disabled, demo }: { disabled: boolean; demo: boolean }) {
  const {
    state: { profile },
    dispatch,
  } = useStore();
  const [homeType, setHomeType] = useState(profile.homeType ?? "");
  const [goal, setGoal] = useState(profile.preferences.goal ?? "");
  const [days, setDays] = useState<DayOfWeek[]>(profile.preferences.availableDays);
  const [eventLabel, setEventLabel] = useState(profile.preferences.event?.label ?? "");
  const [eventDate, setEventDate] = useState(profile.preferences.event?.date ?? "");
  const [saving, setSaving] = useState(false);

  const daysChanged = days.join(",") !== profile.preferences.availableDays.join(",");
  const eventChanged =
    (eventLabel.trim() || null) !== (profile.preferences.event?.label ?? null) ||
    (eventDate || null) !== (profile.preferences.event?.date ?? null);
  const changed =
    (homeType.trim() || null) !== profile.homeType ||
    (goal.trim() || null) !== profile.preferences.goal ||
    daysChanged || eventChanged;

  async function saveProfile() {
    setSaving(true);
    const result = await dispatch({
      type: "profile.update",
      patch: {
        homeType: homeType.trim() || null,
        preferences: {
          availableDays: days,
          goal: goal.trim() || null,
          event: eventLabel.trim() ? { label: eventLabel.trim(), date: eventDate || null } : null,
        },
      },
    });
    setSaving(false);
    if (result.ok) toast.success("Profile saved");
  }

  return (
    <Card>
      <CardHeader>
        <div className="flex flex-wrap items-center gap-2">
          <CardTitle className="flex items-center gap-2">
            <House className="size-4 text-primary" aria-hidden />
            Home profile
          </CardTitle>
          {demo ? <Badge variant="outline">Sample data</Badge> : null}
        </div>
        <CardDescription>
          No address, phone number or contact details are stored.
        </CardDescription>
      </CardHeader>
      <CardContent className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1">
          <Label htmlFor="home-type">Home type</Label>
          <Input
            id="home-type"
            value={homeType}
            maxLength={60}
            placeholder="2BHK apartment"
            disabled={disabled}
            onChange={event => setHomeType(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="home-goal">What matters most?</Label>
          <Input
            id="home-goal"
            value={goal}
            maxLength={200}
            placeholder="Keep the home running smoothly"
            disabled={disabled}
            onChange={event => setGoal(event.target.value)}
          />
        </div>
        <div className="space-y-2 sm:col-span-2">
          <span className="text-sm font-medium">Days you are usually free</span>
          <div className="flex flex-wrap gap-2">
            {dayOptions.map(([value, label]) => {
              const selected = days.includes(value);
              return (
                <button
                  key={value}
                  type="button"
                  aria-pressed={selected}
                  disabled={disabled}
                  onClick={() => setDays(current => selected
                    ? current.filter(day => day !== value)
                    : [...current, value])}
                  className={selected
                    ? "rounded-full border border-primary bg-primary px-3 py-1 text-xs font-medium text-primary-foreground"
                    : "rounded-full border border-border bg-muted/50 px-3 py-1 text-xs text-muted-foreground hover:bg-muted"}
                >
                  {label}
                </button>
              );
            })}
          </div>
          <p className="text-xs text-muted-foreground">
            A scheduling preference, not a maintenance deadline.
          </p>
        </div>
        <div className="space-y-1">
          <Label htmlFor="home-event">Upcoming event (optional)</Label>
          <Input
            id="home-event"
            value={eventLabel}
            maxLength={120}
            placeholder="Guests visiting"
            disabled={disabled}
            onChange={event => setEventLabel(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="home-event-date">Event date (optional)</Label>
          <Input
            id="home-event-date"
            type="date"
            value={eventDate}
            disabled={disabled}
            onChange={event => setEventDate(event.target.value)}
          />
        </div>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="button" onClick={saveProfile} disabled={disabled || !changed || saving}>
            {saving ? <Loader2 className="animate-spin" aria-hidden /> : <Check aria-hidden />}
            Save preferences
          </Button>
          <p className="text-xs text-muted-foreground">
            Timezone: {profile.preferences.timezone}
          </p>
        </div>
      </CardContent>
    </Card>
  );
}

export function MyHomeEditor() {
  const { status, state, dispatch } = useStore();
  const { profile, assets, history } = state;
  const today = todayInTimeZone(profile.preferences.timezone);
  const disabled = status !== "ready";

  const [newRoom, setNewRoom] = useState("");
  const [renamingRoom, setRenamingRoom] = useState<string | null>(null);
  const [roomName, setRoomName] = useState("");

  const [assetDialog, setAssetDialog] = useState<{ open: boolean; asset: Asset | null }>({ open: false, asset: null });
  const [historyDialog, setHistoryDialog] = useState<{
    open: boolean;
    entry: { id: string; label: string; completedOn: string; assetId: string | null } | null;
  }>({ open: false, entry: null });

  if (status === "loading") {
    return (
      <Card aria-busy="true">
        <CardHeader>
          <Skeleton className="h-5 w-40" />
          <Skeleton className="h-4 w-72 max-w-full" />
        </CardHeader>
        <CardContent className="space-y-3">
          <Skeleton className="h-10 w-full rounded-lg" />
          <Skeleton className="h-24 w-full rounded-xl" />
        </CardContent>
      </Card>
    );
  }

  async function addRoom(event: FormEvent) {
    event.preventDefault();
    if (!newRoom.trim()) return;
    const result = await dispatch({ type: "room.add", name: newRoom.trim() });
    if (result.ok) {
      setNewRoom("");
      toast.success("Room added");
    }
  }

  async function renameRoom(roomId: string) {
    if (!roomName.trim()) return;
    const result = await dispatch({ type: "room.rename", roomId, name: roomName.trim() });
    if (result.ok) {
      setRenamingRoom(null);
      setRoomName("");
      toast.success("Room renamed");
    }
  }

  function isDemo() {
    return history.some(entry => entry.source === "demo") ||
      state.tasks.some(task => task.source === "demo");
  }

  return (
    <div className="space-y-6">
      {status === "recovered" ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          Saved data could not be opened. It is protected until you reset local data below.
        </p>
      ) : null}
      {status === "unavailable" ? (
        <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
          Browser storage is unavailable. Changes stay in this tab only.
        </p>
      ) : null}

      <ProfileCard key={state.householdId} disabled={disabled} demo={isDemo()} />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <SlidersHorizontal className="size-4 text-primary" aria-hidden />
            Rooms
          </CardTitle>
          <CardDescription>
            Removing a room keeps its appliances and history, but unlinks them.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={addRoom} className="flex gap-2">
            <Input
              aria-label="New room name"
              value={newRoom}
              maxLength={60}
              placeholder="Add a room, e.g. Kitchen"
              disabled={disabled}
              onChange={event => setNewRoom(event.target.value)}
            />
            <Button type="submit" variant="outline" disabled={disabled || !newRoom.trim()}>
              <Plus aria-hidden />
              Add
            </Button>
          </form>
          {profile.rooms.length === 0 ? (
            <p className="text-sm text-muted-foreground">No rooms saved yet.</p>
          ) : (
            <ul className="space-y-2">
              {profile.rooms.map(room => (
                <li key={room.id} className="flex flex-wrap items-center gap-2 rounded-lg border border-border px-3 py-2">
                  {renamingRoom === room.id ? (
                    <>
                      <Input
                        aria-label={`Rename ${room.name}`}
                        value={roomName}
                        maxLength={60}
                        className="h-9 max-w-xs"
                        onChange={event => setRoomName(event.target.value)}
                      />
                      <Button type="button" size="sm" onClick={() => renameRoom(room.id)}>
                        Save
                      </Button>
                      <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => { setRenamingRoom(null); setRoomName(""); }}
                      >
                        Cancel
                      </Button>
                    </>
                  ) : (
                    <>
                      <span className="flex-1 font-medium">{room.name}</span>
                      <Button
                        type="button"
                        variant="ghost"
                        size="icon-sm"
                        aria-label={`Rename ${room.name}`}
                        disabled={disabled}
                        onClick={() => { setRenamingRoom(room.id); setRoomName(room.name); }}
                      >
                        <Pencil aria-hidden />
                      </Button>
                      <RemoveDialog
                        title={`Remove ${room.name}?`}
                        description="Appliances and history linked to this room stay saved but become unlinked."
                        action={
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() => void dispatch({ type: "room.remove", roomId: room.id })}
                          >
                            Remove room
                          </button>
                        }
                      >
                        <Button
                          type="button"
                          variant="ghost"
                          size="icon-sm"
                          aria-label={`Remove ${room.name}`}
                          disabled={disabled}
                        >
                          <Trash2 aria-hidden />
                        </Button>
                      </RemoveDialog>
                    </>
                  )}
                </li>
              ))}
            </ul>
          )}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <Boxes className="size-4 text-primary" aria-hidden />
                Appliances
              </CardTitle>
              <CardDescription>
                Known service dates only. An empty date stays explicitly unknown.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setAssetDialog({ open: true, asset: null })}
            >
              <Plus aria-hidden />
              Add appliance
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {assets.length === 0 ? (
            <p className="text-sm text-muted-foreground">No appliances saved yet.</p>
          ) : assets.map(asset => (
            <div key={asset.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{asset.label}</p>
                <p className="text-xs text-muted-foreground">
                  {categoryLabels[asset.category]}
                  {asset.roomId
                    ? ` · ${profile.rooms.find(room => room.id === asset.roomId)?.name ?? "Room"}`
                    : ""}
                  {asset.modelNickname ? ` · ${asset.modelNickname}` : ""}
                </p>
                <p className="text-xs text-muted-foreground">
                  {asset.lastServicedOn ? `Last serviced ${asset.lastServicedOn}` : "Service date unknown"}
                </p>
              </div>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${asset.label}`}
                disabled={disabled}
                onClick={() => setAssetDialog({ open: true, asset })}
              >
                <Pencil aria-hidden />
              </Button>
              <RemoveDialog
                title={`Remove ${asset.label}?`}
                description="History and tasks linked to this appliance stay saved but become unlinked."
                action={
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void dispatch({ type: "asset.remove", assetId: asset.id })}
                  >
                    Remove appliance
                  </button>
                }
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${asset.label}`}
                  disabled={disabled}
                >
                  <Trash2 aria-hidden />
                </Button>
              </RemoveDialog>
            </div>
          ))}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <CardTitle className="flex items-center gap-2">
                <CalendarPlus className="size-4 text-primary" aria-hidden />
                Maintenance history
              </CardTitle>
              <CardDescription>
                Work you report. This is context, not a UC transaction record.
              </CardDescription>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={disabled}
              onClick={() => setHistoryDialog({ open: true, entry: null })}
            >
              <Plus aria-hidden />
              Log past maintenance
            </Button>
          </div>
        </CardHeader>
        <CardContent className="space-y-3">
          {history.length === 0 ? (
            <p className="text-sm text-muted-foreground">No history logged yet.</p>
          ) : [...history].reverse().map(entry => (
            <div key={entry.id} className="flex flex-wrap items-center gap-3 rounded-xl border border-border p-3">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{entry.label}</p>
                <p className="text-xs text-muted-foreground">
                  {entry.completedOn}
                  {entry.assetId
                    ? ` · ${assets.find(asset => asset.id === entry.assetId)?.label ?? "Appliance"}`
                    : ""}
                </p>
              </div>
              <Badge variant="secondary">
                {entry.source === "demo" ? "Sample" : "Reported"}
              </Badge>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                aria-label={`Edit ${entry.label}`}
                disabled={disabled}
                onClick={() => setHistoryDialog({
                  open: true,
                  entry: {
                    id: entry.id,
                    label: entry.label,
                    completedOn: entry.completedOn,
                    assetId: entry.assetId,
                  },
                })}
              >
                <Pencil aria-hidden />
              </Button>
              <RemoveDialog
                title={`Remove ${entry.label}?`}
                description="This history entry will be deleted from this browser. This cannot be undone."
                action={
                  <button
                    type="button"
                    disabled={disabled}
                    onClick={() => void dispatch({ type: "history.remove", entryId: entry.id })}
                  >
                    Remove history
                  </button>
                }
              >
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  aria-label={`Remove ${entry.label}`}
                  disabled={disabled}
                >
                  <Trash2 aria-hidden />
                </Button>
              </RemoveDialog>
            </div>
          ))}
        </CardContent>
      </Card>

      <p className="flex items-center gap-2 text-xs text-muted-foreground">
        <ShieldCheck className="size-3" aria-hidden />
        AI proposals are never saved here automatically. Accept or edit them first.
      </p>

      <AssetDialog
        key={`asset-${assetDialog.open}-${assetDialog.asset?.id ?? "new"}`}
        open={assetDialog.open}
        onOpenChange={open => setAssetDialog(current => ({ ...current, open }))}
        initial={assetDialog.asset}
        rooms={profile.rooms}
        today={today}
        onSubmit={async asset => assetDialog.asset
          ? dispatch({ type: "asset.update", assetId: assetDialog.asset.id, patch: asset })
          : dispatch({ type: "asset.add", asset })}
      />

      <HistoryDialog
        key={`history-${historyDialog.open}-${historyDialog.entry?.id ?? "new"}`}
        open={historyDialog.open}
        onOpenChange={open => setHistoryDialog(current => ({ ...current, open }))}
        initial={historyDialog.entry}
        assets={assets}
        today={today}
        onSubmit={async entry => historyDialog.entry
          ? dispatch({ type: "history.update", entryId: historyDialog.entry.id, patch: entry })
          : dispatch({ type: "history.add", entry })}
      />
    </div>
  );
}
