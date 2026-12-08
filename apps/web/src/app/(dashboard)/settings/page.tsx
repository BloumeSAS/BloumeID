"use client";

import * as React from "react";
import { Database, Download, Globe, RefreshCw, Search, Trash2 } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { Badge } from "@/components/ui/badge";
import { Button, buttonVariants } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableMono } from "@/components/ui/copyable-mono";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PublicThreatFeedDTO } from "@/types";

interface SettingsApiResponse {
  trieTotalCidrs: number;
  feeds: PublicThreatFeedDTO[];
  geoip: {
    directory: string;
    mode: "official_maxmind" | "open_mirror";
    licenseKeyConfigured: boolean;
    cityDbLoaded: boolean;
    asnDbLoaded: boolean;
    filesFound: string[];
    fileDetails: Array<{ filename: string; sizeBytes: number; updatedAt: string }>;
    lastSyncStatus?: string;
  };
  retentionDaysDefault: number;
}

interface IpLookupPreviewResult {
  ipAddress: string;
  isVpn: boolean;
  isDatacenter: boolean;
  isTor: boolean;
  isProxy: boolean;
  asnNumber: number | null;
  asnOrg: string | null;
  country: string | null;
  countryName: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
}

export default function SettingsPage() {
  const { dict, refreshTick } = useI18n();
  const [state, setState] = React.useState<SettingsApiResponse | null>(null);
  const [syncing, setSyncing] = React.useState(false);
  const [downloadingGeo, setDownloadingGeo] = React.useState(false);
  const [geoDiagnostic, setGeoDiagnostic] = React.useState<string | null>(null);
  const [retentionDays, setRetentionDays] = React.useState(90);
  const [purging, setPurging] = React.useState(false);
  const [lastPurgedCount, setLastPurgedCount] = React.useState<number | null>(null);
  const [testIp, setTestIp] = React.useState("185.220.101.33");
  const [ipLooking, setIpLooking] = React.useState(false);
  const [ipResult, setIpResult] = React.useState<IpLookupPreviewResult | null>(null);
  const [ipLookupError, setIpLookupError] = React.useState<string | null>(null);

  const loadSettings = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/admin/settings", { signal });
      if (res.ok && !signal?.aborted) {
        const data = (await res.json()) as SettingsApiResponse;
        setState(data);
        setRetentionDays(data.retentionDaysDefault);
      }
    } catch {
      // Ignore abort or transient fetch errors
    }
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    void loadSettings(controller.signal);
    return () => controller.abort();
  }, [loadSettings, refreshTick]);

  const handleSyncFeeds = async () => {
    if (syncing) return;
    setSyncing(true);
    try {
      await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "sync_feeds" }),
      });
      await loadSettings();
    } finally {
      setSyncing(false);
    }
  };

  const handleDownloadGeoLite2 = async () => {
    if (downloadingGeo) return;
    setDownloadingGeo(true);
    setGeoDiagnostic(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "update_geolite2" }),
      });
      const data = (await res.json()) as { updated?: boolean; errors?: string[] };
      if (!res.ok || (data.errors && data.errors.length > 0 && !data.updated)) {
        setGeoDiagnostic(data.errors?.join(" | ") ?? `HTTP ${res.status}`);
      } else if (data.errors && data.errors.length > 0) {
        setGeoDiagnostic(data.errors.join(" | "));
      }
      await loadSettings();
    } catch (err) {
      setGeoDiagnostic(err instanceof Error ? err.message : String(err));
    } finally {
      setDownloadingGeo(false);
    }
  };

  const handleLookupIp = async (e: React.FormEvent) => {
    e.preventDefault();
    if (ipLooking) return;
    setIpLooking(true);
    setIpLookupError(null);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "lookup_ip", ipAddress: testIp }),
      });
      if (res.ok) {
        const data = (await res.json()) as IpLookupPreviewResult;
        setIpResult(data);
      } else {
        const errPayload = (await res.json().catch(() => ({}))) as { error?: string };
        setIpResult(null);
        setIpLookupError(errPayload.error ?? `HTTP ${res.status}`);
      }
    } catch (err) {
      setIpResult(null);
      setIpLookupError(err instanceof Error ? err.message : String(err));
    } finally {
      setIpLooking(false);
    }
  };

  const handlePurge = async () => {
    if (purging) return;
    const safeDays = Number.isFinite(retentionDays)
      ? Math.max(1, Math.min(3650, Math.round(retentionDays)))
      : 90;
    setPurging(true);
    try {
      const res = await fetch("/api/admin/settings", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "purge_events", retentionDays: safeDays }),
      });
      if (res.ok) {
        const data = (await res.json()) as { purgedCount?: number };
        setLastPurgedCount(data.purgedCount ?? 0);
        await loadSettings();
      }
    } catch {
      // Ignore transient network errors on event purge
    } finally {
      setPurging(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{dict.settings.title}</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">{dict.settings.subtitle}</p>
        </div>

        <div className="flex w-full flex-wrap items-center gap-2 sm:w-auto">
          <Button
            type="button"
            variant="secondary"
            data-testid="download-geolite2-btn"
            className="w-full sm:w-auto"
            onClick={handleDownloadGeoLite2}
            disabled={downloadingGeo}
          >
            <Globe className="h-4 w-4" aria-hidden="true" />
            <span>
              {downloadingGeo ? dict.settings.geoipDownloading : dict.settings.geoipDownloadNow}
            </span>
          </Button>

          <Button
            type="button"
            data-testid="sync-feeds-btn"
            className="w-full sm:w-auto"
            onClick={handleSyncFeeds}
            disabled={syncing}
          >
            <RefreshCw className="h-4 w-4" aria-hidden="true" />
            <span>{syncing ? dict.settings.syncing : dict.settings.syncNow}</span>
          </Button>
        </div>
      </div>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">{dict.settings.trieMemoryTitle}</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <Database className="h-6 w-6 shrink-0 text-primary" aria-hidden="true" />
            <span className="font-mono text-2xl font-bold tabular-nums sm:text-3xl">
              {(state?.trieTotalCidrs ?? 0).toLocaleString()}
            </span>
            <span className="text-xs text-muted-foreground">{dict.settings.recordCount}</span>
          </CardContent>
        </Card>

        <Card className="min-w-0 overflow-hidden">
          <CardHeader>
            <CardTitle className="text-base">{dict.settings.geoipStatusTitle}</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <CopyableMono
                value={state?.geoip.directory ?? "/app/data/geoip"}
                copyLabel={dict.common.copy}
                copiedLabel={dict.common.copied}
              />
              <Badge variant="outline">
                {state?.geoip.mode === "official_maxmind"
                  ? dict.settings.geoipModeOfficial
                  : dict.settings.geoipModeMirror}
              </Badge>
            </div>
            <div className="flex flex-wrap gap-2 pt-1">
              <Badge variant={state?.geoip.cityDbLoaded ? "success" : "secondary"}>
                GeoLite2-City: {state?.geoip.cityDbLoaded ? dict.common.active : dict.common.none}
              </Badge>
              <Badge variant={state?.geoip.asnDbLoaded ? "success" : "secondary"}>
                GeoLite2-ASN: {state?.geoip.asnDbLoaded ? dict.common.active : dict.common.none}
              </Badge>
            </div>
            {(geoDiagnostic ?? state?.geoip.lastSyncStatus)?.startsWith("failed:") ||
            (geoDiagnostic ?? state?.geoip.lastSyncStatus)?.startsWith("error:") ||
            geoDiagnostic ? (
              <p
                role="alert"
                className="break-words rounded-md border border-destructive/40 bg-destructive/10 px-2.5 py-1.5 font-mono text-xs text-destructive"
              >
                {geoDiagnostic ?? state?.geoip.lastSyncStatus}
              </p>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Interactive Live IP & CIDR Lookup Tester */}
      <Card className="min-w-0 overflow-hidden">
        <CardHeader>
          <CardTitle className="text-base">{dict.settings.ipTesterTitle}</CardTitle>
          <CardDescription>{dict.settings.ipTesterSubtitle}</CardDescription>
        </CardHeader>
        <CardContent className="space-y-4">
          <form onSubmit={handleLookupIp} aria-busy={ipLooking} className="flex flex-wrap items-center gap-3">
            <Input
              aria-label={dict.settings.ipTesterPlaceholder}
              maxLength={64}
              autoComplete="off"
              spellCheck={false}
              value={testIp}
              onChange={(e) => setTestIp(e.target.value)}
              placeholder={dict.settings.ipTesterPlaceholder}
              className="w-full max-w-sm font-mono text-base sm:text-sm"
              required
            />
            <Button type="submit" size="sm" data-testid="ip-tester-btn" disabled={ipLooking}>
              <Search className="h-4 w-4" aria-hidden="true" />
              <span>{dict.settings.ipTesterButton}</span>
            </Button>
          </form>

          {ipLookupError ? (
            <p
              role="alert"
              className="break-words rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-xs text-destructive"
            >
              {ipLookupError}
            </p>
          ) : null}

          {ipResult ? (
            <div className="grid gap-3 rounded-xl border border-border bg-secondary/20 p-4 sm:grid-cols-3">
              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">IP / ASN</p>
                <div className="mt-1 flex min-w-0 flex-col gap-1">
                  <CopyableMono
                    value={ipResult.ipAddress}
                    copyLabel={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                  {ipResult.asnNumber ? (
                    <CopyableMono
                      value={`AS${ipResult.asnNumber} ${ipResult.asnOrg ?? ""}`}
                      copyLabel={dict.common.copy}
                      copiedLabel={dict.common.copied}
                    />
                  ) : null}
                </div>
              </div>

              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{dict.landing.geoliteLocation}</p>
                <p className="mt-1 break-words font-mono text-xs">
                  {ipResult.country ?? "--"} ({ipResult.countryName ?? "--"}) •{" "}
                  {ipResult.city ?? "--"}
                </p>
                <p className="break-words font-mono text-[11px] text-muted-foreground">
                  Lat/Lon: {ipResult.latitude ?? "--"}, {ipResult.longitude ?? "--"}
                </p>
              </div>

              <div className="min-w-0">
                <p className="text-xs text-muted-foreground">{dict.playground.detectedFlags}</p>
                <div className="mt-1 flex flex-wrap gap-1">
                  {ipResult.isTor ? <Badge variant="destructive">{dict.flags.tor}</Badge> : null}
                  {ipResult.isVpn ? <Badge variant="warning">{dict.flags.vpn}</Badge> : null}
                  {ipResult.isDatacenter ? (
                    <Badge variant="outline">{dict.flags.datacenter}</Badge>
                  ) : null}
                  {!ipResult.isTor && !ipResult.isVpn && !ipResult.isDatacenter ? (
                    <Badge variant="success">{dict.flags.clean}</Badge>
                  ) : null}
                </div>
              </div>
            </div>
          ) : null}
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle className="text-base">{dict.settings.feedName}</CardTitle>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto overscroll-x-contain">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>{dict.settings.feedName}</TableHead>
                  <TableHead>{dict.settings.recordCount}</TableHead>
                  <TableHead>{dict.common.status}</TableHead>
                  <TableHead>{dict.settings.lastSynced}</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {(state?.feeds ?? []).map((feed) => (
                  <TableRow key={feed.feedName}>
                    <TableCell>
                      <CopyableMono
                        value={feed.feedName}
                        copyLabel={dict.common.copy}
                        copiedLabel={dict.common.copied}
                      />
                    </TableCell>
                    <TableCell className="font-mono tabular-nums">{feed.recordCount.toLocaleString()}</TableCell>
                    <TableCell>
                      <Badge variant={feed.status === "ok" ? "success" : "warning"}>
                        {feed.status}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                      {feed.lastSyncedAt ? new Date(feed.lastSyncedAt).toLocaleString() : "-"}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </CardContent>
      </Card>

      <div className="grid gap-6 md:grid-cols-2">
        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">{dict.settings.retentionTitle}</CardTitle>
            <CardDescription>{dict.settings.retentionDescription}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-end gap-3">
            <div className="space-y-1.5">
              <Label htmlFor="retention-days">{dict.settings.daysLabel}</Label>
              <Input
                id="retention-days"
                type="number"
                inputMode="numeric"
                min={1}
                max={3650}
                className="w-28 font-mono"
                value={retentionDays}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  setRetentionDays(Number.isFinite(parsed) && parsed > 0 ? Math.min(3650, Math.trunc(parsed)) : 1);
                }}
              />
            </div>
            <Button type="button" variant="destructive" onClick={handlePurge} disabled={purging}>
              <Trash2 className="h-4 w-4" aria-hidden="true" />
              <span>{dict.settings.purgeButton}</span>
            </Button>
            {lastPurgedCount !== null ? (
              <Badge variant="outline" role="status" aria-live="polite" className="font-mono tabular-nums">
                -{lastPurgedCount.toLocaleString()} {dict.settings.recordCount}
              </Badge>
            ) : null}
          </CardContent>
        </Card>

        <Card className="min-w-0">
          <CardHeader>
            <CardTitle className="text-base">{dict.settings.exportTitle}</CardTitle>
            <CardDescription>{dict.settings.exportDescription}</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-wrap items-center gap-3">
            <a
              href="/api/admin/settings?export=json"
              download
              className={buttonVariants({ variant: "outline" })}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{dict.settings.exportJson}</span>
            </a>
            <a
              href="/api/admin/settings?export=csv"
              download
              className={buttonVariants({ variant: "outline" })}
            >
              <Download className="h-4 w-4" aria-hidden="true" />
              <span>{dict.settings.exportCsv}</span>
            </a>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
