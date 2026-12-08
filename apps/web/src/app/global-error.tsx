"use client";

import { ErrorPageShell } from "@/components/error-page-shell";

export default function GlobalError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <html lang="fr" className="dark">
      <head>
        <meta charSet="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
      </head>
      <body className="min-h-screen overflow-x-clip bg-background font-sans text-foreground antialiased">
        <ErrorPageShell code={500} onRetry={reset} />
      </body>
    </html>
  );
}
