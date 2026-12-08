"use client";

import * as React from "react";
import { CheckCircle2, FileText, Sparkles } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { APP_VERSION_TAG } from "@/lib/version";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";

export default function ReleaseNotesPage() {
  const { dict } = useI18n();

  return (
    <div className="space-y-6">
      <div>
        <div className="flex flex-wrap items-center gap-2.5">
          <FileText className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
            {dict.releasesPage.title}
          </h1>
        </div>
        <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
          {dict.releasesPage.subtitle}
        </p>
      </div>

      <Card className="overflow-hidden border-primary/35">
        <CardHeader className="border-b border-border pb-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2.5">
              <Sparkles className="h-5 w-5 shrink-0 text-primary" aria-hidden="true" />
              <CardTitle className="min-w-0 break-words text-lg">{dict.releasesPage.v1Title}</CardTitle>
            </div>
            <Badge className="shrink-0 font-mono text-xs tabular-nums">{APP_VERSION_TAG}</Badge>
          </div>
          <CardDescription className="font-mono text-xs">
            {dict.releasesPage.v1Date}
          </CardDescription>
        </CardHeader>
        <CardContent className="space-y-3 pt-5">
          {[
            dict.releasesPage.v1Item1,
            dict.releasesPage.v1Item2,
            dict.releasesPage.v1Item3,
            dict.releasesPage.v1Item4,
          ].map((item, idx) => (
            <div
              key={idx}
              className="flex min-w-0 items-start gap-3 rounded-xl border border-border bg-secondary/20 p-4 text-sm text-foreground"
            >
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
              <span className="min-w-0 break-words">{item}</span>
            </div>
          ))}
        </CardContent>
      </Card>
    </div>
  );
}
