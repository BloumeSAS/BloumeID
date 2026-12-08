"use client";

import * as React from "react";
import { Save, Send, Settings2, ShieldCheck, Trash2, Webhook } from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableMono } from "@/components/ui/copyable-mono";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { DataPagination } from "@/components/ui/data-pagination";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import type { PublicSiteDTO, PublicWebhookDeliveryDTO } from "@/types";

export default function WebhooksPage() {
  const { dict, refreshTick, selectedSiteId } = useI18n();
  const [sites, setSites] = React.useState<PublicSiteDTO[]>([]);
  const [deliveries, setDeliveries] = React.useState<PublicWebhookDeliveryDTO[]>([]);
  const [urlDrafts, setUrlDrafts] = React.useState<Record<string, string>>({});
  const [thresholdDrafts, setThresholdDrafts] = React.useState<Record<string, number>>({});
  const [editingSite, setEditingSite] = React.useState<PublicSiteDTO | null>(null);
  const [deliveriesPage, setDeliveriesPage] = React.useState(1);
  const [savingSiteId, setSavingSiteId] = React.useState<string | null>(null);
  const [testingSiteId, setTestingSiteId] = React.useState<string | null>(null);
  const [isLoading, setIsLoading] = React.useState(false);
  const [toast, setToast] = React.useState<string | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
    };
  }, []);

  const showToast = React.useCallback((message: string) => {
    setToast(message);
    if (toastTimerRef.current !== null) {
      clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = setTimeout(() => {
      toastTimerRef.current = null;
      setToast(null);
    }, 3000);
  }, []);
  const pageSize = 10;
  const displayedSites = React.useMemo(
    () => (selectedSiteId === "all" ? sites : sites.filter((s) => s.publicId === selectedSiteId)),
    [sites, selectedSiteId],
  );
  const filteredDeliveries = React.useMemo(
    () =>
      selectedSiteId === "all"
        ? deliveries
        : deliveries.filter((d) => d.sitePublicId === selectedSiteId),
    [deliveries, selectedSiteId],
  );
  const totalDeliveryPages = Math.max(1, Math.ceil(filteredDeliveries.length / pageSize));
  const paginatedDeliveries = React.useMemo(
    () => filteredDeliveries.slice((deliveriesPage - 1) * pageSize, deliveriesPage * pageSize),
    [filteredDeliveries, deliveriesPage],
  );

  const loadData = React.useCallback(async (signal?: AbortSignal) => {
    setIsLoading(true);
    try {
      const res = await fetch("/api/admin/sites?all=true", { signal });
      if (res.ok && !signal?.aborted) {
        const data = (await res.json()) as {
          sites: PublicSiteDTO[];
          webhookDeliveries?: PublicWebhookDeliveryDTO[];
        };
        setSites(data.sites);
        if (data.webhookDeliveries) {
          setDeliveries(data.webhookDeliveries);
        }
        setUrlDrafts((prev) => {
          const next: Record<string, string> = {};
          for (const s of data.sites) {
            next[s.publicId] = prev[s.publicId] ?? (s.webhookUrl ?? "");
          }
          return next;
        });
        setThresholdDrafts((prev) => {
          const next: Record<string, number> = {};
          for (const s of data.sites) {
            next[s.publicId] = prev[s.publicId] ?? s.riskThreshold;
          }
          return next;
        });
      }
    } catch {
      // Ignore abort or transient fetch errors
    } finally {
      if (!signal?.aborted) {
        setIsLoading(false);
      }
    }
  }, []);

  React.useEffect(() => {
    setDeliveriesPage(1);
  }, [selectedSiteId]);

  React.useEffect(() => {
    const controller = new AbortController();
    void loadData(controller.signal);
    return () => controller.abort();
  }, [loadData, refreshTick]);

  const handleSaveWebhook = async (publicId: string, clearUrl = false) => {
    if (savingSiteId === publicId) return;
    setErrorMsg(null);
    setSavingSiteId(publicId);
    const nextUrl = clearUrl ? null : (urlDrafts[publicId] ?? "").trim() || null;
    const rawTh = Number(thresholdDrafts[publicId] ?? 3);
    const nextThreshold = Number.isFinite(rawTh) ? Math.max(0, Math.min(5, Math.round(rawTh))) : 3;
    try {
      const res = await fetch("/api/admin/sites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          publicId,
          webhookUrl: nextUrl,
          riskThreshold: nextThreshold,
        }),
      });
      if (res.ok) {
        showToast(dict.webhooksPage.webhookSaved);
        setEditingSite(null);
        await loadData();
      } else {
        const err = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as {
          error?: string;
        };
        setErrorMsg(err.error ?? `HTTP ${res.status}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : dict.common.none);
    } finally {
      setSavingSiteId(null);
    }
  };

  const handleTestWebhook = async (publicId: string) => {
    if (testingSiteId === publicId) return;
    setErrorMsg(null);
    setTestingSiteId(publicId);
    try {
      const res = await fetch("/api/admin/sites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicId, testWebhook: true }),
      });
      if (res.ok) {
        showToast(dict.sites.webhookSent);
        await loadData();
      } else {
        const err = (await res.json().catch(() => ({ error: `HTTP ${res.status}` }))) as {
          error?: string;
        };
        setErrorMsg(err.error ?? `HTTP ${res.status}`);
      }
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : dict.common.none);
    } finally {
      setTestingSiteId(null);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <Webhook className="h-5 w-5 text-primary" aria-hidden="true" />
            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              {dict.webhooksPage.title}
            </h1>
          </div>
          <p className="mt-1 max-w-4xl text-xs text-muted-foreground sm:text-sm">
            {dict.webhooksPage.subtitle}
          </p>
        </div>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="break-words rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2.5 text-xs text-emerald-500"
        >
          {toast}
        </div>
      ) : null}

      {errorMsg ? (
        <div
          role="alert"
          className="break-words rounded-xl border border-destructive/40 bg-destructive/10 px-4 py-2.5 text-xs text-destructive"
        >
          {errorMsg}
        </div>
      ) : null}

      <div className="grid gap-6 lg:grid-cols-12">
        <Card className="min-w-0 overflow-hidden lg:col-span-7">
          <CardHeader>
            <CardTitle className="text-base">
              {selectedSiteId !== "all" && displayedSites[0]
                ? `${displayedSites[0].name} — ${dict.webhooksPage.endpointConfigTitle}`
                : dict.webhooksPage.endpointConfigTitle}
            </CardTitle>
            <CardDescription>{dict.sites.subtitle}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            {selectedSiteId !== "all" && displayedSites[0] ? (
              (() => {
                const site = displayedSites[0];
                const hasWebhook = Boolean(site.webhookUrl && site.webhookUrl.trim().length > 0);
                return (
                  <div className="space-y-4">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <CopyableMono
                          value={site.publicId}
                          copyLabel={dict.common.copy}
                          copiedLabel={dict.common.copied}
                        />
                        <Badge variant={hasWebhook ? "success" : "secondary"}>
                          {hasWebhook ? dict.common.enabled : dict.common.disabled}
                        </Badge>
                      </div>
                      {hasWebhook ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="secondary"
                          disabled={testingSiteId === site.publicId}
                          onClick={() => handleTestWebhook(site.publicId)}
                        >
                          <Send className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                          <span>{dict.webhooksPage.triggerTest}</span>
                        </Button>
                      ) : null}
                    </div>

                    <div className="grid gap-3 sm:grid-cols-12">
                      <div className="space-y-1.5 sm:col-span-8">
                        <Label htmlFor="single-wh-url">{dict.sites.webhookUrl}</Label>
                        <Input
                          id="single-wh-url"
                          type="url"
                          maxLength={2048}
                          autoComplete="off"
                          spellCheck={false}
                          value={urlDrafts[site.publicId] ?? ""}
                          onChange={(e) =>
                            setUrlDrafts((prev) => ({
                              ...prev,
                              [site.publicId]: e.target.value,
                            }))
                          }
                          placeholder={dict.sites.webhookUrlPlaceholder}
                          className="font-mono text-base sm:text-xs"
                        />
                      </div>
                      <div className="space-y-1.5 sm:col-span-4">
                        <Label htmlFor="single-wh-th">{dict.sites.riskThreshold}</Label>
                        <Input
                          id="single-wh-th"
                          type="number"
                          inputMode="numeric"
                          min={0}
                          max={5}
                          value={thresholdDrafts[site.publicId] ?? site.riskThreshold}
                          onChange={(e) => {
                            const parsed = Number(e.target.value);
                            const safeVal = Number.isFinite(parsed) ? Math.max(0, Math.min(5, Math.trunc(parsed))) : 0;
                            setThresholdDrafts((prev) => ({
                              ...prev,
                              [site.publicId]: safeVal,
                            }));
                          }}
                          className="font-mono text-base tabular-nums sm:text-xs"
                        />
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      <p className="text-xs text-muted-foreground">
                        {dict.webhooksPage.signatureHeader} (HMAC-SHA256)
                      </p>
                      {site.webhookSecret ? (
                        <CopyableMono
                          value={site.webhookSecret}
                          copyLabel={dict.common.copy}
                          copiedLabel={dict.common.copied}
                        />
                      ) : (
                        <code className="block rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
                          {dict.common.none}
                        </code>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
                      {hasWebhook ? (
                        <Button
                          type="button"
                          size="sm"
                          variant="ghost"
                          disabled={savingSiteId === site.publicId}
                          onClick={() => handleSaveWebhook(site.publicId, true)}
                        >
                          <Trash2 className="h-3.5 w-3.5 text-destructive" />
                          <span>{dict.webhooksPage.disableWebhook}</span>
                        </Button>
                      ) : null}
                      <Button
                        type="button"
                        size="sm"
                        disabled={savingSiteId === site.publicId}
                        onClick={() => handleSaveWebhook(site.publicId, false)}
                      >
                        <Save className="h-3.5 w-3.5" />
                        <span>{dict.webhooksPage.saveWebhook}</span>
                      </Button>
                    </div>
                  </div>
                );
              })()
            ) : (
              displayedSites.map((site) => {
              const hasWebhook = Boolean(site.webhookUrl && site.webhookUrl.trim().length > 0);
              return (
                <div
                  key={site.publicId}
                  className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-secondary/20 p-4"
                >
                  <div className="min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">{site.name}</span>
                      <CopyableMono
                        value={site.publicId}
                        copyLabel={dict.common.copy}
                        copiedLabel={dict.common.copied}
                      />
                      <Badge variant={hasWebhook ? "success" : "secondary"}>
                        {hasWebhook ? dict.common.enabled : dict.common.disabled}
                      </Badge>
                    </div>
                    <p className="truncate font-mono text-xs text-muted-foreground">
                      {hasWebhook ? site.webhookUrl : dict.sites.webhookUrlPlaceholder}
                    </p>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    {hasWebhook ? (
                      <Button
                        type="button"
                        size="sm"
                        variant="secondary"
                        disabled={testingSiteId === site.publicId}
                        onClick={() => handleTestWebhook(site.publicId)}
                      >
                        <Send className="h-3.5 w-3.5 text-primary" aria-hidden="true" />
                        <span>{dict.webhooksPage.triggerTest}</span>
                      </Button>
                    ) : null}
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={() => setEditingSite(site)}
                    >
                      <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.webhooksPage.title}</span>
                    </Button>
                  </div>
                </div>
              );
            }))}
          </CardContent>
        </Card>

        <Card className="min-w-0 lg:col-span-5">
          <CardHeader>
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-emerald-500" aria-hidden="true" />
              <CardTitle className="text-base">{dict.webhooksPage.eventPayloadTitle}</CardTitle>
            </div>
          </CardHeader>
          <CardContent>
            <pre className="max-w-full overflow-x-auto overscroll-x-contain rounded-xl border border-border bg-secondary/30 p-4 font-mono text-xs text-foreground">
{`// Header: X-BloumeID-Signature: sha256=<hmac>
{
  "event": "threat.detected",
  "timestamp": "2026-11-26T04:40:00.000Z",
  "siteId": "site_73000000000000001",
  "requestId": "req_73000000000000502",
  "visitorId": "vis_73000000000000102",
  "dangerLevel": 5,
  "confidence": 0.99,
  "flags": {
    "isBot": true,
    "isSpoofed": true,
    "isTor": true,
    "isVpn": false,
    "isDatacenter": true
  },
  "network": {
    "ipAddress": "185.220.101.19",
    "asnNumber": 24940,
    "asnOrg": "Hetzner Online GmbH",
    "country": "DE"
  }
}`}
            </pre>
          </CardContent>
        </Card>
      </div>

      {/* Webhook Deliveries Log Table */}
      <Card>
        <CardHeader>
          <CardTitle className="text-base">{dict.webhooksPage.deliveriesTitle}</CardTitle>
        </CardHeader>
        <CardContent className="overflow-x-auto overscroll-x-contain">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>{dict.events.colRequest}</TableHead>
                <TableHead>{dict.common.status}</TableHead>
                <TableHead>{dict.playground.durationLabel}</TableHead>
                <TableHead>{dict.sites.webhookUrl}</TableHead>
                <TableHead>{dict.events.colTime}</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filteredDeliveries.length === 0 ? (
                <TableRow>
                  <TableCell colSpan={5} className="py-6 text-center text-xs text-muted-foreground">
                    {dict.sites.webhookNoLogs}
                  </TableCell>
                </TableRow>
              ) : (
                paginatedDeliveries.map((wh) => (
                  <TableRow key={wh.publicId}>
                    <TableCell>
                      <CopyableMono
                        value={wh.publicId}
                        copyLabel={dict.common.copy}
                        copiedLabel={dict.common.copied}
                      />
                    </TableCell>
                    <TableCell>
                      <Badge
                        variant={wh.delivered ? "success" : "destructive"}
                        className="font-mono tabular-nums"
                      >
                        {wh.statusCode ?? "ERR"}
                      </Badge>
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums">{wh.durationMs} ms</TableCell>
                    <TableCell className="max-w-[200px] truncate font-mono text-xs text-muted-foreground sm:max-w-xs">
                      {wh.targetUrl}
                    </TableCell>
                    <TableCell className="whitespace-nowrap font-mono text-xs tabular-nums text-muted-foreground">
                      {new Date(wh.createdAt).toLocaleString()}
                    </TableCell>
                  </TableRow>
                ))
              )}
            </TableBody>
          </Table>
          <DataPagination
            page={deliveriesPage}
            pageSize={pageSize}
            totalPages={totalDeliveryPages}
            totalItems={filteredDeliveries.length}
            isLoading={isLoading}
            onPageChange={setDeliveriesPage}
          />
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(editingSite)}
        onOpenChange={(open) => {
          if (!open) setEditingSite(null);
        }}
        title={editingSite ? `${editingSite.name} — ${dict.webhooksPage.title}` : dict.webhooksPage.title}
        description={editingSite?.publicId}
        closeLabel={dict.common.close}
      >
        {editingSite ? (
          <div className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="modal-wh-url">
                {dict.sites.webhookUrl}
              </Label>
              <Input
                id="modal-wh-url"
                type="url"
                autoComplete="off"
                spellCheck={false}
                value={urlDrafts[editingSite.publicId] ?? ""}
                onChange={(e) =>
                  setUrlDrafts((prev) => ({
                    ...prev,
                    [editingSite.publicId]: e.target.value,
                  }))
                }
                placeholder={dict.sites.webhookUrlPlaceholder}
                className="font-mono text-base sm:text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="modal-wh-th">{dict.sites.riskThreshold}</Label>
              <Input
                id="modal-wh-th"
                type="number"
                inputMode="numeric"
                min={0}
                max={5}
                value={thresholdDrafts[editingSite.publicId] ?? editingSite.riskThreshold}
                onChange={(e) => {
                  const parsed = Number(e.target.value);
                  const safeVal = Number.isFinite(parsed) ? Math.max(0, Math.min(5, Math.trunc(parsed))) : 0;
                  setThresholdDrafts((prev) => ({
                    ...prev,
                    [editingSite.publicId]: safeVal,
                  }));
                }}
                className="font-mono text-base sm:text-xs"
              />
            </div>

            <div className="space-y-1.5">
              <p className="text-xs text-muted-foreground">
                {dict.webhooksPage.signatureHeader} (HMAC-SHA256)
              </p>
              {editingSite.webhookSecret ? (
                <CopyableMono
                  value={editingSite.webhookSecret}
                  copyLabel={dict.common.copy}
                  copiedLabel={dict.common.copied}
                />
              ) : (
                <code className="block break-all rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
                  {dict.common.none}
                </code>
              )}
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2 pt-2">
              {Boolean(editingSite.webhookUrl && editingSite.webhookUrl.trim().length > 0) ? (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={savingSiteId === editingSite.publicId}
                  onClick={() => handleSaveWebhook(editingSite.publicId, true)}
                >
                  <Trash2 className="h-3.5 w-3.5 text-destructive" aria-hidden="true" />
                  <span>{dict.webhooksPage.disableWebhook}</span>
                </Button>
              ) : null}
              <Button
                type="button"
                size="sm"
                disabled={savingSiteId === editingSite.publicId}
                onClick={() => handleSaveWebhook(editingSite.publicId, false)}
              >
                <Save className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{dict.webhooksPage.saveWebhook}</span>
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>
    </div>
  );
}
