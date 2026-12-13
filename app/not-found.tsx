import Link from "next/link";
import { Compass } from "lucide-react";

import { Button } from "@/components/ui/button";

export const metadata = { title: "Page not found" };

export default function NotFound() {
  return (
    <div className="flex min-h-[60vh] flex-col items-center justify-center gap-4 text-center">
      <span className="grid size-14 place-items-center rounded-2xl bg-muted text-muted-foreground">
        <Compass className="size-7" aria-hidden />
      </span>
      <h1 className="text-2xl font-semibold">Page not found</h1>
      <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
        This page does not exist. Head back to your home dashboard to continue
        planning.
      </p>
      <Button asChild>
        <Link href="/home">Go home</Link>
      </Button>
    </div>
  );
}
