import type { Metadata } from "next";
import { Database, ShieldCheck } from "lucide-react";

import { LocalDataPanel } from "@/components/home/local-data-panel";
import { MyHomeEditor } from "@/components/home/my-home-editor";
import { PageHeader } from "@/components/shell/page-header";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { site } from "@/lib/site";

export const metadata: Metadata = {
  title: "My Home",
};

export default function MyHomePage() {
  return (
    <div className="space-y-6">
      <PageHeader
        eyebrow="Household"
        title="My Home"
        description="Manage the home details you have approved. They stay in this browser and do not sync across devices; pending AI proposals stay in this tab."
      />

      <LocalDataPanel />

      <MyHomeEditor />

      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Database className="size-4 text-primary" aria-hidden />
            Data & privacy
          </CardTitle>
          <CardDescription>
            Local-first storage with explicit limits and clear demo labels.
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-4 text-sm leading-relaxed text-muted-foreground">
          <p>
            Approved household data is stored locally in this browser and does
            not sync across devices. It can be erased, and clearing browser
            storage will remove it. Pending AI proposals are kept only in this
            tab and are re-checked against your current home before approval.
          </p>
          <p className="flex items-start gap-2">
            <ShieldCheck className="mt-0.5 size-4 shrink-0 text-primary" aria-hidden />
            <span>{site.privacySummary}</span>
          </p>
          <p>
            Sample households are synthetic and labelled. Nothing here claims a
            real UC booking, service visit or maintenance measurement.
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
