"use client";

import * as React from "react";
import { ChevronDown, ChevronRight } from "lucide-react";

export function CollapsibleJsonViewer({
  data,
  title,
  defaultExpanded = false,
}: {
  data: unknown;
  title: string;
  defaultExpanded?: boolean;
}) {
  const [expanded, setExpanded] = React.useState(defaultExpanded);
  const panelId = React.useId();
  const formatted = React.useMemo(
    () => (expanded ? JSON.stringify(data ?? null, null, 2) : ""),
    [data, expanded]
  );

  return (
    <div className="min-w-0 max-w-full overflow-hidden rounded-lg border border-border bg-secondary/30">
      <button
        type="button"
        aria-expanded={expanded}
        aria-controls={panelId}
        onClick={() => setExpanded((prev) => !prev)}
        className="flex w-full min-w-0 cursor-pointer items-center justify-between gap-2 px-3 py-2.5 text-left text-xs font-semibold text-foreground hover:bg-secondary/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background sm:px-4"
      >
        <span className="min-w-0 truncate">{title}</span>
        {expanded ? (
          <ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
        )}
      </button>
      {expanded ? (
        <pre
          id={panelId}
          role="region"
          aria-label={title}
          className="max-h-96 max-w-full overflow-auto overscroll-x-contain whitespace-pre-wrap break-all border-t border-border p-3 font-mono text-[11px] text-muted-foreground sm:whitespace-pre sm:break-normal sm:p-4 sm:text-xs"
        >
          {formatted}
        </pre>
      ) : null}
    </div>
  );
}

