"use client";

import { CalendarClock, Loader2, MessageSquarePlus, Sparkles } from "lucide-react";
import { useState } from "react";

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
import { requestPlan } from "@/lib/ai/client";
import { proposalResponseSchema, type ProposalOperation } from "@/lib/domain/schemas";
import { site } from "@/lib/site";
import type { AiMode } from "@/lib/site";
import { useStore } from "@/lib/store/store-provider";

type Notice = { tone: "info" | "error" | "success"; text: string };
type Kind = "plan" | "capture" | "replan";

const operationFor: Record<Kind, ProposalOperation> = {
  plan: "generate_plan",
  capture: "capture_task",
  replan: "replan",
};

export function PlannerPanel({ mode }: { mode: AiMode }) {
  const { status, state, stageProposal } = useStore();
  const [consent, setConsent] = useState(false);
  const [loading, setLoading] = useState<Kind | null>(null);
  const [capture, setCapture] = useState("");
  const [replan, setReplan] = useState("");
  const [notice, setNotice] = useState<Notice | null>(null);
  const [questions, setQuestions] = useState<string[]>([]);

  const live = mode === "live";
  const unavailable = mode === "unavailable";
  const ready = status === "ready";
  const blocked = !ready || unavailable || loading !== null || (live && !consent);

  async function run(kind: Kind) {
    if (blocked) return;
    const input = (kind === "replan" ? replan : capture).trim();
    if (kind !== "plan" && !input) {
      setNotice({
        tone: "error",
        text: kind === "capture"
          ? "Describe what is coming up in a few words first."
          : "Describe what changed, and any day you are free.",
      });
      return;
    }
    setLoading(kind);
    setNotice(null);
    setQuestions([]);
    const result = await requestPlan(state, operationFor[kind], input);
    if (!result.ok) {
      setLoading(null);
      setNotice({ tone: "error", text: result.message });
      return;
    }
    const parsed = proposalResponseSchema.safeParse(result.data);
    if (!parsed.success) {
      setLoading(null);
      setNotice({ tone: "error", text: "The AI response could not be read. Your plan has not changed." });
      return;
    }
    const staged = await stageProposal(parsed.data);
    setLoading(null);
    if (!staged.ok) {
      setNotice({ tone: "error", text: staged.message });
      return;
    }
    setQuestions(parsed.data.questions);
    if (kind === "capture") setCapture("");
    if (kind === "replan") setReplan("");
    const count = parsed.data.actions.length;
    setNotice(count
      ? {
          tone: "success",
          text: `${count} ${count === 1 ? "suggestion" : "suggestions"} ready below. Nothing is saved until you accept each one.`,
        }
      : {
          tone: "info",
          text: parsed.data.questions.length
            ? "The AI needs a little more detail. Answer in your own words and try again, or add a task manually."
            : kind === "replan"
              ? "No date changes suggested. Your plan is unchanged, which is a valid result."
              : "No maintenance suggested for now. An empty plan is a valid result.",
        });
  }

  return (
    <Card className="bg-ai-soft ring-0">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-xl">
          <Sparkles className="size-5 text-primary" aria-hidden />
          Plan with AI
        </CardTitle>
        <CardDescription>
          Ask for a flexible 90-day plan, describe one thing that needs attention, or replan
          around a change. Suggestions stay separate until you accept them.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-4">
        {live ? (
          <label className="flex items-start gap-3 rounded-xl border border-border bg-background/80 p-3 text-sm">
            <input
              type="checkbox"
              checked={consent}
              onChange={event => setConsent(event.target.checked)}
              className="mt-0.5 size-4 accent-primary"
            />
            <span>
              <span className="font-medium">Before live AI:</span> {site.privacySummary}
            </span>
          </label>
        ) : null}

        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <Button
            type="button"
            size="lg"
            onClick={() => void run("plan")}
            disabled={blocked}
            data-testid="generate-plan"
          >
            {loading === "plan" ? <Loader2 className="animate-spin" aria-hidden /> : <Sparkles aria-hidden />}
            {loading === "plan" ? "Finding suggestions…" : "Generate my plan"}
          </Button>
          <p className="text-xs text-muted-foreground">
            Uses your saved home details and anything you enter in “Something coming up?” below.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="planner-capture">Something coming up?</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="planner-capture"
              value={capture}
              maxLength={1500}
              placeholder="Guests arrive next Sunday, and I only have time on Saturday…"
              disabled={!ready || unavailable || loading !== null}
              onChange={event => setCapture(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void run("capture");
                }
              }}
              data-testid="capture-input"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void run("capture")}
              disabled={blocked || !capture.trim()}
              data-testid="capture-submit"
              className="sm:w-auto"
            >
              {loading === "capture" ? <Loader2 className="animate-spin" aria-hidden /> : <MessageSquarePlus aria-hidden />}
              {loading === "capture" ? "Reading…" : "Find a task"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            Use “Find a task” for one suggestion or “Generate my plan” for the full plan.
          </p>
        </div>

        <div className="space-y-2">
          <Label htmlFor="planner-replan">Need to shift things?</Label>
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              id="planner-replan"
              value={replan}
              maxLength={1500}
              placeholder="I'm travelling this weekend — move flexible tasks to the following weekend…"
              disabled={!ready || unavailable || loading !== null}
              onChange={event => setReplan(event.target.value)}
              onKeyDown={event => {
                if (event.key === "Enter" && !event.shiftKey) {
                  event.preventDefault();
                  void run("replan");
                }
              }}
              data-testid="replan-input"
            />
            <Button
              type="button"
              variant="outline"
              onClick={() => void run("replan")}
              disabled={blocked || !replan.trim()}
              data-testid="replan-submit"
              className="sm:w-auto"
            >
              {loading === "replan" ? <Loader2 className="animate-spin" aria-hidden /> : <CalendarClock aria-hidden />}
              {loading === "replan" ? "Replanning…" : "Suggest changes"}
            </Button>
          </div>
          <p className="text-xs text-muted-foreground">
            I show before and after dates first. Completed tasks and locked dates are never changed.
          </p>
        </div>

        {unavailable ? (
          <p className="text-xs text-muted-foreground">
            Live AI is not configured. You can still add and manage tasks manually.
          </p>
        ) : status !== "ready" && status !== "loading" ? (
          <p className="text-xs text-destructive">
            Saved browser data is unavailable. You can still add tasks in this tab.
          </p>
        ) : null}

        {notice ? (
          <div
            role={notice.tone === "error" ? "alert" : "status"}
            className={notice.tone === "error"
              ? "rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-sm text-destructive"
              : "rounded-lg border border-border bg-background/80 px-3 py-2 text-sm text-muted-foreground"}
          >
            {notice.text}
            {questions.length ? (
              <ul className="mt-1.5 list-disc space-y-1 pl-5 text-foreground/80">
                {questions.map(question => <li key={question}>{question}</li>)}
              </ul>
            ) : null}
          </div>
        ) : null}
      </CardContent>
    </Card>
  );
}
