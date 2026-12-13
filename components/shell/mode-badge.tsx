import { FlaskConical, Sparkles } from "lucide-react";

import { Badge } from "@/components/ui/badge";
import { cn } from "@/lib/utils";
import type { AiMode } from "@/lib/site";
import { site } from "@/lib/site";

export function ModeBadge({
  mode,
  className,
}: {
  mode: AiMode;
  className?: string;
}) {
  if (mode === "unavailable") {
    return <Badge variant="secondary" className={className}>AI unavailable</Badge>;
  }

  if (mode === "live") {
    return (
      <Badge
        variant="outline"
        className={cn(
          "gap-1.5 border-primary/30 bg-primary/10 text-primary",
          className,
        )}
      >
        <Sparkles className="size-3" aria-hidden />
        <span className="text-xs font-medium text-primary">
          Live AI
        </span>
      </Badge>
    );
  }

  return (
    <Badge
      variant="outline"
      className={cn(
        "gap-1.5 border-border bg-muted text-muted-foreground",
        className,
      )}
    >
      <FlaskConical className="size-3" aria-hidden />
      <span className="text-xs font-medium">
        Demo mode
      </span>
    </Badge>
  );
}

/* Live AI privacy notice — shown when mode is "live" */
export function LivePrivacyNotice() {
  if (site.privacySummary === "") return null;
  return (
    <p
      className={cn(
        "text-xs leading-relaxed text-muted-foreground mt-2",
        "border-t border-border pt-4",
      )}
    >
      <span className="font-medium">Before live AI:</span> {site.privacySummary}
    </p>
  );
}