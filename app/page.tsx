import Link from "next/link";
import {
  ArrowRight,
  CalendarRange,
  ShieldCheck,
  Sparkles,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

import { ModeBadge } from "@/components/shell/mode-badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { site } from "@/lib/site";
import { configuredMode } from "@/lib/ai/config";

const features: { icon: LucideIcon; title: string; body: string }[] = [
  {
    icon: Sparkles,
    title: "Understands your home",
    body: "Describe your home naturally. Details you do not know stay unknown rather than guessed.",
  },
  {
    icon: CalendarRange,
    title: "Plans around real life",
    body: "A tentative 90-day plan that respects your weekends, events and existing tasks.",
  },
  {
    icon: ShieldCheck,
    title: "You stay in control",
    body: "Edit a suggestion or dismiss it. Only the ones you accept become part of your plan.",
  },
];

export default function WelcomePage() {
  const mode = configuredMode();

  return (
    <div className="flex flex-col gap-10 py-4 sm:py-8">
      <section className="space-y-6">
        <div className="flex flex-wrap items-center gap-2">
          <ModeBadge mode={mode} />
          <span className="text-xs font-medium uppercase tracking-[0.14em] text-muted-foreground">
            Independent student prototype
          </span>
        </div>

        <div className="space-y-4">
          <h1 className="max-w-2xl text-4xl font-semibold leading-[1.08] sm:text-5xl">
            {site.tagline}
          </h1>
          <p className="max-w-xl text-base leading-relaxed text-muted-foreground sm:text-lg">
            Spend less time remembering what needs doing. Describe your home
            and see how AI could help you plan the next 90 days, even when
            there’s nothing to do right now.
          </p>
        </div>

        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap">
          <Button asChild size="lg">
            <Link href="/onboarding">
              Describe my home
              <ArrowRight aria-hidden />
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href="/my-home">Explore sample home</Link>
          </Button>
        </div>

      </section>

      <section className="grid gap-4 lg:grid-cols-3">
        {features.map((feature) => (
          <Card key={feature.title}>
            <CardHeader>
              <span className="grid size-10 place-items-center rounded-xl bg-ai-soft text-ai">
                <feature.icon className="size-5" aria-hidden />
              </span>
              <CardTitle>{feature.title}</CardTitle>
              <CardDescription>{feature.body}</CardDescription>
            </CardHeader>
          </Card>
        ))}
      </section>

      <section>
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2">
              <ShieldCheck className="size-4 text-primary" aria-hidden />
              Privacy, in plain language
            </CardTitle>
            <CardDescription>
              Local-first by design, with explicit boundaries around AI.
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-3 text-sm leading-relaxed text-muted-foreground">
            <p>
              Your approved home details are stored locally in this browser.
              They do not sync across devices and can be erased at any time.
            </p>
            <p>{site.privacySummary}</p>
            <p>
              UC HomePlan never books services, sends messages, schedules
              notifications, takes payments or contacts professionals. AI
              proposes; you decide and act.
            </p>
          </CardContent>
        </Card>
      </section>
    </div>
  );
}
