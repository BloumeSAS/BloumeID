"use client";

import * as React from "react";
import { Activity, BarChart3, Download } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { Badge } from "@/components/ui/badge";
import { buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableMono } from "@/components/ui/copyable-mono";
import { DataPagination } from "@/components/ui/data-pagination";
import { paginateArray } from "@/lib/pagination";
import type { PublicSiteDTO } from "@/types";

export default function UsagePage() {
  const { dict, selectedSiteId, refreshTick } = useI18n();
  const [sites, setSites] = React.useState<PublicSiteDTO[]>([]);
  const [periodEvents, setPeriodEvents] = React.useState<number | null>(null);
  const [fpProPercent, setFpProPercent] = React.useState<number>(0);
  const [thumbmarkPercent, setThumbmarkPercent] = React.useState<number>(0);
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(10);
  const [isLoading, setIsLoading] = React.useState(false);

  React.useEffect(() => {
    setPage(1);
  }, [selectedSiteId]);

  React.useEffect(() => {
    const controller = new AbortController();
    setIsLoading(true);
    const params = new URLSearchParams({ period: "30d", siteId: selectedSiteId });
    void Promise.all([
      fetch("/api/admin/sites?all=true", { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { sites?: PublicSiteDTO[] } | null) => {
          if (data?.sites && !controller.signal.aborted) setSites(data.sites);
        })
        .catch(() => undefined),
      fetch(`/api/admin/dashboard?${params.toString()}`, { signal: controller.signal })
        .then((r) => (r.ok ? r.json() : null))
        .then(
          (
            data: {
              totalEvents?: number;
              recentHighRiskEvents?: Array<{ linkedId: string | null; tag: unknown }>;
            } | null
          ) => {
            if (typeof data?.totalEvents === "number" && !controller.signal.aborted) {
              setPeriodEvents(data.totalEvents);
              const evts = data.recentHighRiskEvents ?? [];
              if (data.totalEvents === 0 || evts.length === 0) {
                setFpProPercent(0);
                setThumbmarkPercent(0);
              } else {
                const fpTagged = evts.filter((e) => Boolean(e.linkedId) || Boolean(e.tag)).length;
                const fpPct = Math.round((fpTagged / evts.length) * 100);
                setFpProPercent(fpPct);
                setThumbmarkPercent(100 - fpPct);
              }
            }
          }
        )
        .catch(() => undefined),
    ]).finally(() => {
      if (!controller.signal.aborted) setIsLoading(false);
    });
    return () => controller.abort();
  }, [selectedSiteId, refreshTick]);

  const scopedSites = React.useMemo(
    () => (selectedSiteId === "all" ? sites : sites.filter((s) => s.publicId === selectedSiteId)),
    [sites, selectedSiteId]
  );
  const siteSum30d = scopedSites.reduce((acc, s) => acc + (s.requests30d ?? 0), 0);
  const total30d = Math.max(periodEvents ?? 0, siteSum30d);
  const paginatedSites = React.useMemo(
    () => paginateArray(scopedSites, page, pageSize),
    [scopedSites, page, pageSize]
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{dict.usagePage.title}</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">{dict.usagePage.subtitle}</p>
        </div>

        <a
          href="/api/admin/settings?export=csv"
          download
          className={buttonVariants({ variant: "outline", size: "sm", className: "w-full sm:w-auto" })}
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          <span>{dict.settings.exportCsv}</span>
        </a>
      </div>

      <div className="grid gap-4 md:grid-cols-3" aria-busy={isLoading}>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="min-w-0 truncate text-sm">{dict.usagePage.totalRequests30d}</CardTitle>
            <BarChart3 className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {total30d.toLocaleString()}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="min-w-0 truncate text-sm">{dict.usagePage.thumbmarkCalls}</CardTitle>
            <Activity className="h-4 w-4 shrink-0 text-sky-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {thumbmarkPercent}%
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
            <CardTitle className="min-w-0 truncate text-sm">{dict.usagePage.fpProCalls}</CardTitle>
            <Activity className="h-4 w-4 shrink-0 text-emerald-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">{fpProPercent}%</CardContent>
        </Card>
      </div>

      <div className="grid gap-4">
        {paginatedSites.items.length === 0 ? (
          <Card>
            <CardContent className="py-10 text-center text-xs text-muted-foreground">
              {dict.common.noSitesYet}
            </CardContent>
          </Card>
        ) : null}
        {paginatedSites.items.map((s) => (
          <Card key={s.publicId} className="min-w-0 overflow-hidden">
            <CardContent className="flex min-w-0 flex-wrap items-center justify-between gap-4 pt-6">
              <div className="min-w-0 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="truncate font-semibold">{s.name}</span>
                  <CopyableMono
                    value={s.publicId}
                    copyLabel={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                <Badge variant="outline">
                  {dict.sites.requests24h}: {(s.requests24h ?? 0).toLocaleString()}
                </Badge>
                <Badge variant="secondary">
                  {dict.sites.requests30d}: {(s.requests30d ?? 0).toLocaleString()}
                </Badge>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>

      <DataPagination
        page={paginatedSites.pagination.page}
        pageSize={paginatedSites.pagination.pageSize}
        totalItems={paginatedSites.pagination.totalItems}
        totalPages={paginatedSites.pagination.totalPages}
        isLoading={isLoading}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
    </div>
  );
}

