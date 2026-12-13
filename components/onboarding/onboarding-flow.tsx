"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  ArrowRight,
  CalendarPlus,
  CheckCircle2,
  CircleHelp,
  House,
  Loader2,
  PencilLine,
  Plus,
  RotateCcw,
  ShieldCheck,
  Sparkles,
  Trash2,
} from "lucide-react";
import { toast } from "sonner";

import { ModeBadge } from "@/components/shell/mode-badge";
import { PageHeader } from "@/components/shell/page-header";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { buildPlanRequest } from "@/lib/ai/schemas";
import { categoryOptions, dayOptions } from "@/lib/catalog/labels";
import { todayInTimeZone } from "@/lib/domain/dates";
import {
  createManualDraft,
  draftFromProposal,
  hasOnboardingChanges,
  onboardingDraftStatus,
  type OnboardingDraft,
} from "@/lib/domain/onboarding";
import type { AiMode } from "@/lib/site";
import { site } from "@/lib/site";
import {
  clearOnboardingDraft,
  loadOnboardingDraft,
  saveOnboardingDraft,
} from "@/lib/store/onboarding-session";
import { useStore } from "@/lib/store/store-provider";

type Phase = "describe" | "review" | "saved";

const examples = [
  "I live in a 2BHK with one AC and a water purifier.",
  "The AC was serviced on 2026-05-10. Guests arrive next weekend and I am mostly free on weekends.",
  "Two bedrooms, a kitchen and a geyser. I don't remember the last service dates.",
];

function storageKey(prefix: string) {
  return `${prefix}-${crypto.randomUUID()}`;
}

type Store = ReturnType<typeof useStore>;

export function OnboardingFlow({ mode }: { mode: AiMode }) {
  const store = useStore();
  if (store.status === "loading") {
    return (
      <div className="space-y-6">
        <PageHeader
          eyebrow="Set up"
          title="Describe your home"
          description="A sentence or two is enough. Details you do not know stay unknown."
        />
        <Card aria-busy="true">
          <CardHeader>
            <Skeleton className="h-5 w-44" />
            <Skeleton className="h-4 w-80 max-w-full" />
          </CardHeader>
          <CardContent className="space-y-3">
            <Skeleton className="h-32 w-full rounded-xl" />
            <Skeleton className="h-10 w-52 rounded-lg" />
          </CardContent>
        </Card>
      </div>
    );
  }
  return <OnboardingReady key={store.state.householdId} mode={mode} store={store} />;
}

function OnboardingReady({ mode, store }: { mode: AiMode; store: Store }) {
  const router = useRouter();
  const {
    status,
    state,
    state: { profile },
    saveOnboarding,
    loadSample,
  } = store;
  const [restored] = useState(() => loadOnboardingDraft());
  const [draft, setDraft] = useState<OnboardingDraft | null>(() =>
    restored.draft && onboardingDraftStatus(restored.draft, store.state) !== "foreign"
      ? restored.draft
      : null);
  const [phase, setPhase] = useState<Phase>(draft ? "review" : "describe");
  const [text, setText] = useState("");
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [consent, setConsent] = useState(false);
  const warnedStorage = useRef(false);

  const today = todayInTimeZone(profile.preferences.timezone);
  const draftStatus = draft ? onboardingDraftStatus(draft, state) : "ok";
  const stale = draftStatus !== "ok";
  const canSave = Boolean(draft) && !saving && !stale && status === "ready" &&
    hasOnboardingChanges(draft!, state);

  useEffect(() => {
    if (restored.draft && onboardingDraftStatus(restored.draft, store.state) === "foreign") {
      clearOnboardingDraft();
    }
  }, [restored, store.state]);

  useEffect(() => {
    if (phase !== "review" || !draft) return;
    if (!saveOnboardingDraft(draft) && !warnedStorage.current) {
      warnedStorage.current = true;
      toast.warning("This tab cannot keep a draft. Finish reviewing before refreshing.");
    }
  }, [draft, phase]);

  function editDraft(change: (current: OnboardingDraft) => OnboardingDraft) {
    setDraft(current =>
      current ? { ...change(current), updatedAt: new Date().toISOString() } : current);
  }

  async function extract() {
    if (loading || !text.trim()) return;
    if (mode === "live" && !consent) {
      setError("Confirm you understand the live AI data notice before extracting.");
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const body = buildPlanRequest(state, "onboard", text.trim());
      const response = await fetch("/api/ai/plan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      const data: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = data && typeof data === "object" && "error" in data
          ? String((data as { error?: unknown }).error)
          : "AI setup is unavailable. You can set up manually instead.";
        setError(message);
        return;
      }
      const next = draftFromProposal(data, state);
      setDraft(next);
      saveOnboardingDraft(next);
      setPhase("review");
    } catch (cause) {
      setError(cause instanceof Error
        ? cause.message
        : "AI setup is unavailable. You can set up manually instead.");
    } finally {
      setLoading(false);
    }
  }

  function startManual() {
    const next = createManualDraft(state);
    setDraft(next);
    saveOnboardingDraft(next);
    setError(null);
    setPhase("review");
  }

  async function exploreSample() {
    const result = await loadSample();
    if (result.ok) router.push("/my-home");
  }

  function startOver() {
    if (draft && hasOnboardingChanges(draft, state) &&
        !window.confirm("Discard this review? Nothing has been saved yet.")) return;
    clearOnboardingDraft();
    setDraft(null);
    setText("");
    setError(null);
    setPhase("describe");
  }

  async function save() {
    if (!draft || saving) return;
    setSaving(true);
    setError(null);
    const result = await saveOnboarding(draft);
    setSaving(false);
    if (result.ok) {
      clearOnboardingDraft();
      setPhase("saved");
    } else {
      setError(result.message);
    }
  }

  const roomNameOptions = draft
    ? [...profile.rooms.map(room => room.name), ...draft.rooms.map(room => room.name.trim())]
        .filter(Boolean)
        .filter((name, index, list) =>
          list.findIndex(item => item.toLowerCase() === name.toLowerCase()) === index)
    : [];
  const assetRefOptions = draft
    ? [
        ...state.assets.map(asset => ({ value: `saved:${asset.id}`, label: asset.label })),
        ...draft.assets
          .filter(asset => asset.label.trim())
          .map(asset => ({ value: `draft:${asset.key}`, label: `${asset.label} (new)` })),
      ]
    : [];

  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Set up"
        title={phase === "saved" ? "Your home is ready" : "Describe your home"}
        description={phase === "review"
          ? "Check the details AI extracted. Edit anything that is not exact, then save only what you confirm."
          : "A sentence or two is enough. Details you do not know stay unknown."}
        actions={phase === "review" ? (
          <Button type="button" variant="ghost" size="sm" onClick={startOver}>
            <RotateCcw aria-hidden />
            Start over
          </Button>
        ) : (
          <Button asChild variant="ghost" size="sm">
            <Link href="/">
              <ArrowLeft aria-hidden />
              Back
            </Link>
          </Button>
        )}
      />

      {phase === "describe" ? (
        <>
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <Sparkles className="size-4 text-ai" aria-hidden />
                In your own words
              </CardTitle>
              <CardDescription>
                Home type, rooms, appliances you own, recent upkeep and when you are
                usually free. No names, exact addresses or contact details.
              </CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="space-y-2">
                <Label htmlFor="describe-home">Describe your home</Label>
                <Textarea
                  id="describe-home"
                  value={text}
                  maxLength={1500}
                  onChange={event => setText(event.target.value)}
                  disabled={loading}
                  placeholder="For example: I live in a 2BHK with one AC and a water purifier. I got the AC serviced on 2026-05-10 and I don't remember the purifier service date."
                  className="min-h-32"
                  aria-describedby="describe-home-note"
                />
                <p id="describe-home-note" className="text-xs text-muted-foreground">
                  {text.length}/1500 characters. Nothing is sent until you press Extract.
                </p>
              </div>

              <div className="flex flex-wrap gap-2">
                {examples.map((example, index) => (
                  <button
                    key={example}
                    type="button"
                    disabled={loading}
                    onClick={() => setText(example)}
                    className="rounded-full border border-border bg-muted/60 px-3 py-1 text-left text-xs text-muted-foreground transition-colors hover:bg-muted disabled:opacity-50"
                  >
                    Example {index + 1}
                  </button>
                ))}
              </div>

              <div className="rounded-xl border border-border bg-muted/40 p-4 text-sm leading-relaxed text-muted-foreground">
                <p className="flex items-center gap-2 font-medium text-foreground">
                  <ShieldCheck className="size-4 text-primary" aria-hidden />
                  Before live AI
                </p>
                <p className="mt-2">{site.privacySummary}</p>
                <p className="mt-2">
                  Your saved home stays in this browser and does not sync across devices.
                  Use fictional details only.
                </p>
              </div>

              {mode === "live" ? (
                <label className="flex items-start gap-3 rounded-xl border border-border p-3 text-sm">
                  <input
                    type="checkbox"
                    checked={consent}
                    onChange={event => setConsent(event.target.checked)}
                    className="mt-0.5 size-4 accent-primary"
                  />
                  <span>
                    I understand relevant details go to Google Gemini and I will not
                    enter personal or confidential information.
                  </span>
                </label>
              ) : null}

              {error ? (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}

              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <Button
                  type="button"
                  size="lg"
                  onClick={extract}
                  disabled={loading || !text.trim() || status !== "ready" || mode === "unavailable"}
                >
                  {loading ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
                  {loading ? "Reading your description…" : "Extract with AI"}
                  {!loading ? <ArrowRight aria-hidden /> : null}
                </Button>
                <Button type="button" size="lg" variant="outline" onClick={startManual} disabled={loading}>
                  <PencilLine aria-hidden />
                  Set up manually
                </Button>
              </div>
              {mode === "unavailable" ? (
                <p className="text-xs text-muted-foreground">
                  Live AI is not configured. Manual setup works without it.
                </p>
              ) : null}
              {status !== "ready" && status !== "loading" ? (
                <p className="text-xs text-destructive">
                  Saved browser data is unavailable. Manual setup in this tab stays temporary.
                </p>
              ) : null}
            </CardContent>
          </Card>

          <div className="grid gap-4 sm:grid-cols-2">
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <PencilLine className="size-4 text-primary" aria-hidden />
                  Prefer manual entry?
                </CardTitle>
                <CardDescription>
                  Add rooms, appliances and past maintenance yourself. No AI request
                  is made.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button type="button" variant="outline" size="lg" onClick={startManual}>
                  Set up manually
                </Button>
              </CardContent>
            </Card>
            <Card>
              <CardHeader>
                <CardTitle className="flex items-center gap-2">
                  <House className="size-4 text-primary" aria-hidden />
                  Just exploring?
                </CardTitle>
                <CardDescription>
                  Load an explicitly labelled synthetic household in this browser.
                </CardDescription>
              </CardHeader>
              <CardContent>
                <Button type="button" variant="outline" size="lg" onClick={exploreSample}>
                  Explore sample home
                </Button>
              </CardContent>
            </Card>
          </div>
        </>
      ) : null}

      {phase === "review" && draft ? (
        <>
          <Card className="bg-ai-soft ring-0">
            <CardHeader>
              <div className="flex flex-wrap items-center gap-2">
                <CardTitle>Review before saving</CardTitle>
                {draft.mode === "manual" ? (
                  <Badge variant="secondary">Manual setup</Badge>
                ) : (
                  <ModeBadge mode={draft.mode === "live" ? "live" : "demo"} />
                )}
                {stale ? <Badge variant="destructive">Needs refresh</Badge> : null}
              </div>
              <CardDescription>{draft.summary || "Nothing has been saved yet."}</CardDescription>
            </CardHeader>
            <CardContent className="space-y-4">
              {stale ? (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  {draftStatus === "foreign"
                    ? "This review belongs to a different household. Start over to avoid mixing homes."
                    : "Your home changed in another tab or after this review began. Start over to extract fresh details."}
                </p>
              ) : null}
              {draft.questions.length ? (
                <div className="rounded-lg border border-border bg-background px-3 py-2 text-sm">
                  <p className="flex items-center gap-2 font-medium">
                    <CircleHelp className="size-4 text-primary" aria-hidden />
                    A few details are unknown
                  </p>
                  <ul className="mt-2 list-disc space-y-1 pl-6 text-muted-foreground">
                    {draft.questions.map(question => <li key={question}>{question}</li>)}
                  </ul>
                  <p className="mt-2 text-xs text-muted-foreground">
                    Edit the cards below if you know the answer. Unknown dates stay unknown.
                  </p>
                </div>
              ) : null}
              {!draft.rooms.some(room => room.name.trim()) &&
              !draft.assets.some(asset => asset.label.trim()) &&
              !draft.history.some(entry => entry.label.trim()) &&
              !hasOnboardingChanges(draft, state) ? (
                <p className="rounded-lg border border-dashed border-border px-3 py-4 text-sm text-muted-foreground">
                  No household details were extracted. You can add them below or start over.
                </p>
              ) : null}
              {error ? (
                <p role="alert" className="rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive">
                  {error}
                </p>
              ) : null}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Home profile</CardTitle>
              <CardDescription>
                Home type and scheduling preferences. Unknown fields stay empty.
              </CardDescription>
            </CardHeader>
            <CardContent className="grid gap-4 sm:grid-cols-2">
              <div className="space-y-2">
                <Label htmlFor="review-home-type">Home type</Label>
                <Input
                  id="review-home-type"
                  value={draft.homeType ?? ""}
                  placeholder="2BHK apartment"
                  maxLength={60}
                  onChange={event => editDraft(current => ({
                    ...current, homeType: event.target.value || null }))}
                />
              </div>
              <div className="space-y-2">
                <Label htmlFor="review-goal">What matters most?</Label>
                <Input
                  id="review-goal"
                  value={draft.goal ?? ""}
                  placeholder="Keep the home running smoothly"
                  maxLength={200}
                  onChange={event => editDraft(current => ({
                    ...current, goal: event.target.value || null }))}
                />
              </div>
              <div className="space-y-2 sm:col-span-2">
                <span className="text-sm font-medium">Days you are usually free</span>
                <div className="flex flex-wrap gap-2">
                  {dayOptions.map(([value, label]) => {
                    const selected = draft.availableDays.includes(value);
                    return (
                      <button
                        key={value}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => editDraft(current => ({
                          ...current,
                          availableDays: selected
                            ? current.availableDays.filter(day => day !== value)
                            : [...current.availableDays, value],
                        }))}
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
              <div className="space-y-2 sm:col-span-2">
                <span className="text-sm font-medium">Upcoming event (optional)</span>
                {draft.event ? (
                  <div className="grid gap-2 sm:grid-cols-[1fr_12rem_auto]">
                    <Input
                      aria-label="Event name"
                      value={draft.event.label}
                      maxLength={120}
                      onChange={event => editDraft(current => ({
                        ...current,
                        event: current.event
                          ? { ...current.event, label: event.target.value }
                          : null,
                      }))}
                    />
                    <Input
                      aria-label="Event date"
                      type="date"
                      value={draft.event.date ?? ""}
                      onChange={event => editDraft(current => ({
                        ...current,
                        event: current.event
                          ? { ...current.event, date: event.target.value || null }
                          : null,
                      }))}
                    />
                    <Button
                      type="button"
                      variant="ghost"
                      onClick={() => editDraft(current => ({ ...current, event: null }))}
                    >
                      <Trash2 aria-hidden />
                      Remove
                    </Button>
                  </div>
                ) : (
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => editDraft(current => ({
                      ...current, event: { label: "", date: null } }))}
                  >
                    <CalendarPlus aria-hidden />
                    Add event
                  </Button>
                )}
                <p className="text-xs text-muted-foreground">
                  Events shape tentative scheduling only. No reminders are sent.
                </p>
              </div>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Rooms</CardTitle>
                  <CardDescription>Only rooms you confirm are saved.</CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => editDraft(current => ({
                    ...current,
                    rooms: [...current.rooms, { key: storageKey("room"), name: "" }],
                  }))}
                >
                  <Plus aria-hidden />
                  Add room
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-2">
              {draft.rooms.length === 0 ? (
                <p className="text-sm text-muted-foreground">No new rooms to review.</p>
              ) : draft.rooms.map(room => (
                <div key={room.key} className="flex gap-2">
                  <Input
                    aria-label="Room name"
                    value={room.name}
                    placeholder="Kitchen"
                    maxLength={60}
                    onChange={event => editDraft(current => ({
                      ...current,
                      rooms: current.rooms.map(item =>
                        item.key === room.key ? { ...item, name: event.target.value } : item),
                    }))}
                  />
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon"
                    aria-label={`Remove ${room.name || "room"}`}
                    onClick={() => editDraft(current => ({
                      ...current,
                      rooms: current.rooms.filter(item => item.key !== room.key),
                    }))}
                  >
                    <Trash2 aria-hidden />
                  </Button>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Appliances</CardTitle>
                  <CardDescription>
                    Known service dates only. Leave the date empty when you are unsure.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => editDraft(current => ({
                    ...current,
                    assets: [...current.assets, {
                      key: storageKey("asset"), category: "other", label: "",
                      roomName: null, lastServicedOn: null, modelNickname: null,
                    }],
                  }))}
                >
                  <Plus aria-hidden />
                  Add appliance
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-4">
              {draft.assets.length === 0 ? (
                <p className="text-sm text-muted-foreground">No new appliances to review.</p>
              ) : draft.assets.map(asset => (
                <div key={asset.key} className="rounded-xl border border-border p-3">
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div className="space-y-1">
                      <Label htmlFor={`asset-label-${asset.key}`}>Name</Label>
                      <Input
                        id={`asset-label-${asset.key}`}
                        value={asset.label}
                        placeholder="Bedroom AC"
                        maxLength={80}
                        onChange={event => editDraft(current => ({
                          ...current,
                          assets: current.assets.map(item =>
                            item.key === asset.key ? { ...item, label: event.target.value } : item),
                        }))}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`asset-category-${asset.key}`}>Category</Label>
                      <select
                        id={`asset-category-${asset.key}`}
                        value={asset.category}
                        onChange={event => editDraft(current => ({
                          ...current,
                          assets: current.assets.map(item => item.key === asset.key
                            ? { ...item, category: event.target.value as typeof item.category }
                            : item),
                        }))}
                        className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        {categoryOptions.map(([value, label]) => (
                          <option key={value} value={value}>{label}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`asset-room-${asset.key}`}>Room (optional)</Label>
                      <select
                        id={`asset-room-${asset.key}`}
                        value={asset.roomName ?? ""}
                        onChange={event => editDraft(current => ({
                          ...current,
                          assets: current.assets.map(item => item.key === asset.key
                            ? { ...item, roomName: event.target.value || null }
                            : item),
                        }))}
                        className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                      >
                        <option value="">Not specified</option>
                        {roomNameOptions.map(name => (
                          <option key={name} value={name}>{name}</option>
                        ))}
                      </select>
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`asset-serviced-${asset.key}`}>Last serviced (optional)</Label>
                      <Input
                        id={`asset-serviced-${asset.key}`}
                        type="date"
                        max={today}
                        value={asset.lastServicedOn ?? ""}
                        onChange={event => editDraft(current => ({
                          ...current,
                          assets: current.assets.map(item => item.key === asset.key
                            ? { ...item, lastServicedOn: event.target.value || null }
                            : item),
                        }))}
                      />
                    </div>
                    <div className="space-y-1 sm:col-span-2">
                      <Label htmlFor={`asset-model-${asset.key}`}>Model nickname (optional)</Label>
                      <Input
                        id={`asset-model-${asset.key}`}
                        value={asset.modelNickname ?? ""}
                        placeholder="Living room unit"
                        maxLength={80}
                        onChange={event => editDraft(current => ({
                          ...current,
                          assets: current.assets.map(item => item.key === asset.key
                            ? { ...item, modelNickname: event.target.value || null }
                            : item),
                        }))}
                      />
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => editDraft(current => ({
                        ...current,
                        assets: current.assets.filter(item => item.key !== asset.key),
                      }))}
                    >
                      <Trash2 aria-hidden />
                      Remove
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <CardTitle>Previous maintenance</CardTitle>
                  <CardDescription>
                    Past work you report. History never claims a UC booking.
                  </CardDescription>
                </div>
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => editDraft(current => ({
                    ...current,
                    history: [...current.history, {
                      key: storageKey("history"), label: "",
                      completedOn: null, assetRef: null,
                    }],
                  }))}
                >
                  <Plus aria-hidden />
                  Log past maintenance
                </Button>
              </div>
            </CardHeader>
            <CardContent className="space-y-3">
              {draft.history.length === 0 ? (
                <p className="text-sm text-muted-foreground">No previous maintenance to review.</p>
              ) : draft.history.map(entry => (
                <div key={entry.key} className="grid gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_10rem_1fr_auto]">
                  <div className="space-y-1">
                    <Label htmlFor={`history-label-${entry.key}`}>Work</Label>
                    <Input
                      id={`history-label-${entry.key}`}
                      value={entry.label}
                      placeholder="AC service"
                      maxLength={120}
                      onChange={event => editDraft(current => ({
                        ...current,
                        history: current.history.map(item =>
                          item.key === entry.key ? { ...item, label: event.target.value } : item),
                      }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`history-date-${entry.key}`}>Date</Label>
                    <Input
                      id={`history-date-${entry.key}`}
                      type="date"
                      max={today}
                      value={entry.completedOn ?? ""}
                      onChange={event => editDraft(current => ({
                        ...current,
                        history: current.history.map(item => item.key === entry.key
                          ? { ...item, completedOn: event.target.value || null }
                          : item),
                      }))}
                    />
                  </div>
                  <div className="space-y-1">
                    <Label htmlFor={`history-asset-${entry.key}`}>Appliance (optional)</Label>
                    <select
                      id={`history-asset-${entry.key}`}
                      value={entry.assetRef ?? ""}
                      onChange={event => editDraft(current => ({
                        ...current,
                        history: current.history.map(item => item.key === entry.key
                          ? { ...item, assetRef: event.target.value || null }
                          : item),
                      }))}
                      className="h-10 w-full rounded-lg border border-input bg-transparent px-3 text-sm focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50"
                    >
                      <option value="">Not linked</option>
                      {assetRefOptions.map(option => (
                        <option key={option.value} value={option.value}>{option.label}</option>
                      ))}
                    </select>
                  </div>
                  <div className="flex items-end">
                    <Button
                      type="button"
                      variant="ghost"
                      size="icon"
                      aria-label={`Remove ${entry.label || "history entry"}`}
                      onClick={() => editDraft(current => ({
                        ...current,
                        history: current.history.filter(item => item.key !== entry.key),
                      }))}
                    >
                      <Trash2 aria-hidden />
                    </Button>
                  </div>
                  {!entry.completedOn && entry.label.trim() ? (
                    <p className="text-xs text-destructive sm:col-span-4">
                      Add a date to save this entry, or remove it. Dates are never guessed.
                    </p>
                  ) : null}
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="sticky bottom-20 z-10 flex flex-col gap-2 rounded-xl border border-border bg-background/95 p-3 shadow-sm backdrop-blur sm:flex-row sm:items-center sm:justify-between md:bottom-4">
            <p className="text-xs text-muted-foreground">
              Only confirmed details are saved to this browser. You can edit them later in My Home.
            </p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button type="button" variant="outline" onClick={startOver} disabled={saving}>
                Cancel
              </Button>
              <Button
                type="button"
                size="lg"
                onClick={save}
                disabled={!canSave}
                data-testid="save-onboarding"
              >
                {saving ? <Loader2 className="animate-spin" aria-hidden /> : <CheckCircle2 aria-hidden />}
                {saving ? "Saving…" : "Save confirmed details"}
              </Button>
            </div>
          </div>
        </>
      ) : null}

      {phase === "saved" ? (
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2 text-xl">
              <CheckCircle2 className="size-5 text-success" aria-hidden />
              Saved in this browser
            </CardTitle>
            <CardDescription>
              Your approved details are used as context for planning. They do not sync
              across devices.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[
                ["Rooms", state.profile.rooms.length],
                ["Appliances", state.assets.length],
                ["History", state.history.length],
                ["Open tasks", state.tasks.filter(task => task.status !== "completed").length],
              ].map(([label, value]) => (
                <div key={String(label)} className="rounded-xl border border-border bg-muted/40 p-3">
                  <p className="text-lg font-semibold tabular-nums">{value}</p>
                  <p className="text-xs text-muted-foreground">{label}</p>
                </div>
              ))}
            </div>
            <div className="flex flex-col gap-2 sm:flex-row">
              <Button asChild size="lg">
                <Link href="/my-home">
                  Review My Home
                  <ArrowRight aria-hidden />
                </Link>
              </Button>
              <Button asChild variant="outline" size="lg">
                <Link href="/home">Go to Home</Link>
              </Button>
              <Button type="button" variant="ghost" size="lg" onClick={startOver}>
                Add more details
              </Button>
            </div>
          </CardContent>
        </Card>
      ) : null}

      <p className="text-xs leading-relaxed text-muted-foreground">
        UC HomePlan proposes maintenance ideas; it never books services, sends messages or
        acts on your behalf.
      </p>
    </div>
  );
}
