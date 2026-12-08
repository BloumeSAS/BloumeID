"use client";

import * as React from "react";
import { Check, Copy } from "lucide-react";
import { cn } from "@/lib/utils";

export interface MonoCopyProps {
  value: string;
  truncate?: number;
  className?: string;
  copyAriaLabel?: string;
}

export function MonoCopy({
  value,
  truncate,
  className,
  copyAriaLabel = "Copy identifier",
}: MonoCopyProps) {
  const [copied, setCopied] = React.useState(false);
  const copyTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
    };
  }, []);

  const handleCopy = async (e: React.MouseEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    try {
      await navigator.clipboard.writeText(value);
      setCopied(true);
      if (copyTimerRef.current !== null) {
        clearTimeout(copyTimerRef.current);
      }
      copyTimerRef.current = setTimeout(() => {
        copyTimerRef.current = null;
        setCopied(false);
      }, 1800);
    } catch {
      // Fallback ignored in headless environments without clipboard permission
    }
  };

  const displayed =
    truncate && value.length > truncate ? `${value.slice(0, truncate)}…` : value;

  return (
    <span
      className={cn(
        "inline-flex min-w-0 max-w-full items-center gap-1.5 rounded-md border border-border/60 bg-secondary/50 px-2 py-0.5 font-mono text-xs text-foreground",
        className
      )}
      title={value}
    >
      <span className="min-w-0 truncate select-all">{displayed}</span>
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copyAriaLabel}
        aria-pressed={copied}
        className="inline-flex h-4 w-4 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:text-primary focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 focus-visible:ring-offset-background"
      >
        {copied ? (
          <Check className="h-3 w-3 text-emerald-400" aria-hidden="true" />
        ) : (
          <Copy className="h-3 w-3" aria-hidden="true" />
        )}
      </button>
    </span>
  );
}
