"use client";

import * as React from "react";
import { Cpu, Database, Globe, HeartPulse, Server } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { APP_VERSION } from "@/lib/version";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

interface HealthResponse {
  status: string;
  version: string;
  workerId: number;
  threatTrieCidrs: number;
  badAsnCount?: number;
  sdkBundleSizeKb?: number;
  geoipLoaded: boolean;
  geoipMode: string;
  timestamp: string;
}

export default function HealthPage() {
  const { dict, refreshTick } = useI18n();
  const [health, setHealth] = React.useState<HealthResponse | null>(null);

  React.useEffect(() => {
    const controller = new AbortController();
    fetch("/api/health", { signal: controller.signal })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: HealthResponse | null) => {
        if (data && !controller.signal.aborted) setHealth(data);
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [refreshTick]);

  const items = [
    {
      title: dict.healthPage.dbCard,
      icon: Database,
      value: "PostgreSQL 17 + Prisma",
      ok: health?.status === "ok",
    },
    {
      title: dict.healthPage.redisCard,
      icon: Server,
      value: "Valkey / Redis 8",
      ok: health?.status === "ok",
    },
    {
      title: dict.healthPage.trieCard,
      icon: Cpu,
      value: `${(health?.threatTrieCidrs ?? 0).toLocaleString()} CIDRs / ${(health?.badAsnCount ?? 0).toLocaleString()} ASNs`,
      ok: (health?.threatTrieCidrs ?? 0) > 0,
    },
    {
      title: dict.healthPage.geoipCard,
      icon: Globe,
      value: health?.geoipLoaded ? "GeoLite2-City + ASN" : health?.geoipMode ?? "open_mirror",
      ok: Boolean(health),
    },
    {
      title: dict.healthPage.sdkCard,
      icon: HeartPulse,
      value: `v${health?.version ?? APP_VERSION} (${health?.sdkBundleSizeKb ?? 42} KB)`,
      ok: true,
    },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{dict.healthPage.title}</h1>
        <p className="text-xs text-muted-foreground sm:text-sm">{dict.healthPage.subtitle}</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy={!health}>
        {items.map((item) => {
          const Icon = item.icon;
          return (
            <Card key={item.title} className="min-w-0 overflow-hidden">
              <CardHeader className="flex flex-row items-center justify-between gap-2 pb-2">
                <CardTitle className="min-w-0 truncate text-sm font-medium">{item.title}</CardTitle>
                <Icon className="h-4 w-4 shrink-0 text-primary" aria-hidden="true" />
              </CardHeader>
              <CardContent className="flex flex-wrap items-center justify-between gap-2">
                <span className="min-w-0 break-words font-mono text-sm font-semibold tabular-nums text-foreground">
                  {item.value}
                </span>
                <Badge variant={item.ok ? "success" : "warning"} className="shrink-0">
                  {dict.healthPage.healthy}
                </Badge>
              </CardContent>
            </Card>
          );
        })}
      </div>
    </div>
  );
}

