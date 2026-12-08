"use client";

import * as React from "react";
import {
  Activity,
  Code2,
  Eye,
  EyeOff,
  Globe,
  KeyRound,
  Plus,
  RefreshCw,
  Search,
  Send,
  Settings2,
  Trash2,
} from "lucide-react";
import { useI18n } from "@/i18n/provider";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { CopyableMono } from "@/components/ui/copyable-mono";
import { DataPagination } from "@/components/ui/data-pagination";
import { Dialog } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { SiteFormModal } from "@/components/sites/site-form-modal";
import { paginateArray } from "@/lib/pagination";
import { cn } from "@/lib/utils";
import type { PublicSiteDTO } from "@/types";

export default function SitesPage() {
  const { dict, refreshTick, selectedSiteId, triggerManualRefresh } = useI18n();
  const [sites, setSites] = React.useState<PublicSiteDTO[]>([]);
  const [query, setQuery] = React.useState("");
  const [debouncedQuery, setDebouncedQuery] = React.useState("");
  const [savingSite, setSavingSite] = React.useState(false);
  const [deletingSite, setDeletingSite] = React.useState(false);
  const [statusFilter, setStatusFilter] = React.useState<"all" | "active" | "paused">("all");
  const [page, setPage] = React.useState(1);
  const [pageSize, setPageSize] = React.useState(9);

  // Modals State
  const [createOpen, setCreateOpen] = React.useState(false);

  const [sdkModalSite, setSdkModalSite] = React.useState<PublicSiteDTO | null>(null);
  const [keysModalSite, setKeysModalSite] = React.useState<PublicSiteDTO | null>(null);
  const [revealSecret, setRevealSecret] = React.useState(false);

  const [configModalSite, setConfigModalSite] = React.useState<PublicSiteDTO | null>(null);
  const [editName, setEditName] = React.useState("");
  const [editDomains, setEditDomains] = React.useState("");
  const [editWebhook, setEditWebhook] = React.useState("");
  const [editThreshold, setEditThreshold] = React.useState(3);
  const [editIsActive, setEditIsActive] = React.useState(true);

  const [deleteModalSite, setDeleteModalSite] = React.useState<PublicSiteDTO | null>(null);
  const [toast, setToast] = React.useState<string | null>(null);
  const toastTimerRef = React.useRef<ReturnType<typeof setTimeout> | null>(null);
  const configAbortRef = React.useRef<AbortController | null>(null);

  React.useEffect(() => {
    return () => {
      if (toastTimerRef.current !== null) {
        clearTimeout(toastTimerRef.current);
      }
      configAbortRef.current?.abort();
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

  const loadSites = React.useCallback(async (signal?: AbortSignal) => {
    try {
      const res = await fetch("/api/admin/sites?all=true", { signal });
      if (res.ok && !signal?.aborted) {
        const data = (await res.json()) as { sites: PublicSiteDTO[] };
        setSites(data.sites);
      }
    } catch {
      // Ignore abort or transient fetch errors
    }
  }, []);

  React.useEffect(() => {
    const controller = new AbortController();
    void loadSites(controller.signal);
    return () => controller.abort();
  }, [loadSites, refreshTick]);

  React.useEffect(() => {
    const id = setTimeout(() => setDebouncedQuery(query), 200);
    return () => clearTimeout(id);
  }, [query]);

  const filteredSites = React.useMemo(() => {
    return sites.filter((s) => {
      if (selectedSiteId !== "all" && s.publicId !== selectedSiteId) return false;
      if (statusFilter === "active" && !s.isActive) return false;
      if (statusFilter === "paused" && s.isActive) return false;
      if (!debouncedQuery.trim()) return true;
      const q = debouncedQuery.toLowerCase();
      return (
        s.name.toLowerCase().includes(q) ||
        s.publicKey.toLowerCase().includes(q) ||
        s.domains.some((d) => d.toLowerCase().includes(q))
      );
    });
  }, [sites, debouncedQuery, statusFilter, selectedSiteId]);

  const scopedSites = React.useMemo(
    () => (selectedSiteId === "all" ? sites : sites.filter((s) => s.publicId === selectedSiteId)),
    [sites, selectedSiteId],
  );
  const total24h = scopedSites.reduce((acc, s) => acc + (s.requests24h ?? 0), 0);
  const total30d = scopedSites.reduce((acc, s) => acc + (s.requests30d ?? 0), 0);
  const activeCount = scopedSites.filter((s) => s.isActive).length;

  const handlePatchSite = async (
    publicId: string,
    payload: Record<string, unknown>
  ): Promise<PublicSiteDTO | null> => {
    if (savingSite) return null;
    setSavingSite(true);
    try {
      const res = await fetch("/api/admin/sites", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ publicId, ...payload }),
      });
      if (res.ok) {
        const data = (await res.json()) as { site: PublicSiteDTO };
        setSites((prev) => prev.map((s) => (s.publicId === publicId ? data.site : s)));
        if (keysModalSite?.publicId === publicId) setKeysModalSite(data.site);
        if (configModalSite?.publicId === publicId) setConfigModalSite(data.site);
        triggerManualRefresh();
        if (payload.testWebhook) {
          showToast(dict.sites.webhookSent);
        }
        return data.site;
      }
    } catch {
      // Ignore transient network errors on site patch
    } finally {
      setSavingSite(false);
    }
    return null;
  };

  const hydrateConfigFields = React.useCallback((site: PublicSiteDTO) => {
    setEditName(site.name);
    setEditDomains(site.domains.join(", "));
    setEditWebhook(site.webhookUrl ?? "");
    setEditThreshold(site.riskThreshold);
    setEditIsActive(site.isActive);
  }, []);

  const closeConfigModal = React.useCallback(() => {
    configAbortRef.current?.abort();
    setConfigModalSite(null);
    setEditName("");
    setEditDomains("");
    setEditWebhook("");
    setEditThreshold(3);
    setEditIsActive(true);
  }, []);

  const openConfigModal = (site: PublicSiteDTO) => {
    configAbortRef.current?.abort();
    const controller = new AbortController();
    configAbortRef.current = controller;
    setConfigModalSite(site);
    hydrateConfigFields(site);
    fetch(`/api/admin/sites/${encodeURIComponent(site.publicId)}`, {
      signal: controller.signal,
    })
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { site?: PublicSiteDTO } | null) => {
        if (data?.site && !controller.signal.aborted) {
          setConfigModalSite(data.site);
          hydrateConfigFields(data.site);
        }
      })
      .catch(() => undefined);
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!configModalSite) return;
    const domains = editDomains
      .split(",")
      .map((d) => d.trim())
      .filter(Boolean);
    if (domains.length === 0) {
      showToast(dict.sites.allowedDomains);
      return;
    }
    const safeThreshold = Number.isFinite(editThreshold)
      ? Math.max(0, Math.min(5, Math.round(editThreshold)))
      : 3;
    const updated = await handlePatchSite(configModalSite.publicId, {
      name: editName.trim(),
      domains,
      webhookUrl: editWebhook.trim() ? editWebhook.trim() : null,
      riskThreshold: safeThreshold,
      isActive: editIsActive,
    });
    if (updated) {
      closeConfigModal();
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteModalSite || deletingSite) return;
    setDeletingSite(true);
    try {
      const res = await fetch(
        `/api/admin/sites?publicId=${encodeURIComponent(deleteModalSite.publicId)}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setSites((prev) => prev.filter((s) => s.publicId !== deleteModalSite.publicId));
        setDeleteModalSite(null);
        triggerManualRefresh();
      }
    } catch {
      // Ignore transient network errors on site delete
    } finally {
      setDeletingSite(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Minimalist Header + Primary "+ Create Site" Modal Trigger */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-xl font-bold tracking-tight sm:text-2xl">{dict.sites.title}</h1>
          <p className="text-xs text-muted-foreground sm:text-sm">{dict.sites.subtitle}</p>
        </div>

        <Button
          type="button"
          data-testid="open-create-site-modal"
          onClick={() => setCreateOpen(true)}
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{dict.sites.createSite}</span>
        </Button>
      </div>

      {toast ? (
        <div
          role="status"
          aria-live="polite"
          className="break-words rounded-xl border border-emerald-500/40 bg-emerald-500/10 px-4 py-2 text-xs text-emerald-500"
        >
          {toast}
        </div>
      ) : null}

      {/* 3 Compact Summary KPIs */}
      <div className="grid gap-4 sm:grid-cols-3">
        <Card className="min-w-0 overflow-hidden">
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {dict.common.active}
            </CardTitle>
            <Globe className="h-4 w-4 text-primary" aria-hidden="true" />
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {activeCount.toLocaleString()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {dict.sites.requests24h}
            </CardTitle>
            <Activity className="h-4 w-4 text-sky-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {total24h.toLocaleString()}
          </CardContent>
        </Card>
        <Card>
          <CardHeader className="flex flex-row items-center justify-between pb-2">
            <CardTitle className="text-xs font-medium text-muted-foreground">
              {dict.sites.requests30d}
            </CardTitle>
            <Activity className="h-4 w-4 text-emerald-500" aria-hidden="true" />
          </CardHeader>
          <CardContent className="font-mono text-2xl font-bold tabular-nums">
            {total30d.toLocaleString()}
          </CardContent>
        </Card>
      </div>

      {/* Single-Site Dedicated View vs Multi-Site Grid */}
      {selectedSiteId !== "all" && scopedSites[0] ? (
        (() => {
          const site = scopedSites[0];
          return (
            <div className="grid gap-6 lg:grid-cols-12">
              <Card className="min-w-0 lg:col-span-7">
                <CardHeader>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2.5">
                      <span
                        aria-hidden="true"
                        className={cn(
                          "h-2.5 w-2.5 shrink-0 rounded-full",
                          site.isActive ? "bg-emerald-500" : "bg-muted-foreground",
                        )}
                      />
                      <CardTitle className="text-base">{site.name}</CardTitle>
                      <Badge variant={site.isActive ? "success" : "secondary"}>
                        {site.isActive ? dict.common.active : dict.common.inactive}
                      </Badge>
                    </div>
                    <CopyableMono
                      value={site.publicId}
                      copyLabel={dict.common.copy}
                      copiedLabel={dict.common.copied}
                    />
                  </div>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">{dict.sites.allowedDomains}</Label>
                    <div className="flex flex-wrap gap-1.5">
                      {site.domains.map((d) => (
                        <Badge key={d} variant="outline" className="font-mono text-[11px]">
                          {d}
                        </Badge>
                      ))}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 pt-2">
                    <Button size="sm" variant="outline" onClick={() => openConfigModal(site)}>
                      <Settings2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.common.actions}</span>
                    </Button>
                    <Button size="sm" variant="outline" onClick={() => setSdkModalSite(site)}>
                      <Code2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>SDK</span>
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-destructive"
                      onClick={() => setDeleteModalSite(site)}
                    >
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{dict.common.delete}</span>
                    </Button>
                  </div>
                </CardContent>
              </Card>

              <Card className="min-w-0 lg:col-span-5">
                <CardHeader>
                  <CardTitle className="text-base">{dict.sites.publicKey}</CardTitle>
                </CardHeader>
                <CardContent className="space-y-4">
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">{dict.sites.publicKey}</Label>
                    <CopyableMono
                      value={site.publicKey}
                      copyLabel={dict.common.copy}
                      copiedLabel={dict.common.copied}
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs text-muted-foreground">{dict.sites.secretKey}</Label>
                    <code className="block break-all rounded-md border border-border bg-secondary/40 px-2.5 py-1.5 font-mono text-xs text-muted-foreground">
                      {site.secretKeyHint}
                    </code>
                  </div>
                  <Button
                    size="sm"
                    variant="outline"
                    onClick={() => {
                      setRevealSecret(false);
                      setKeysModalSite(site);
                    }}
                  >
                    <KeyRound className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{dict.sites.rotateKeys}</span>
                  </Button>
                </CardContent>
              </Card>
            </div>
          );
        })()
      ) : (
        <>
          {/* Search & Status Filter Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-md">
          <Search
            className="pointer-events-none absolute left-3 top-2.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <Input
            aria-label={dict.common.search}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={dict.common.search}
            className="pl-9"
          />
        </div>

        <div
          role="group"
          aria-label={dict.sites.statusLabel}
          className="inline-flex max-w-full flex-wrap rounded-xl border border-border bg-card p-1 text-xs"
        >
          {(
            [
              ["all", dict.common.allSites],
              ["active", dict.common.active],
              ["paused", dict.common.inactive],
            ] as const
          ).map(([st, label]) => (
            <button
              key={st}
              type="button"
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              className={cn(
                "cursor-pointer rounded-lg px-3 py-1 font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
                statusFilter === st
                  ? "bg-primary text-primary-foreground"
                  : "text-muted-foreground hover:text-foreground"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* Clean Sites Grid (Max 3 cards per row, 100% Modal actions) */}
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        {paginateArray(filteredSites, page, pageSize).items.map((site) => (
          <Card
            key={site.publicId}
            className="flex min-w-0 flex-col overflow-hidden transition-colors hover:border-primary/35"
          >
            <CardContent className="flex flex-1 flex-col justify-between gap-4 pt-5">
              <div className="space-y-2">
                <div className="flex flex-wrap items-center gap-2.5">
                  <span
                    aria-hidden="true"
                    className={cn(
                      "h-2.5 w-2.5 shrink-0 rounded-full",
                      site.isActive ? "bg-emerald-500" : "bg-muted-foreground"
                    )}
                  />
                  <span className="min-w-0 truncate text-base font-bold text-foreground">{site.name}</span>
                  <CopyableMono
                    value={site.publicId}
                    copyLabel={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                  <Badge variant={site.webhookUrl ? "success" : "secondary"} className="text-[11px]">
                    {site.webhookUrl ? dict.common.enabled : dict.common.disabled}
                  </Badge>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <CopyableMono
                    value={site.publicKey}
                    copyLabel={dict.common.copy}
                    copiedLabel={dict.common.copied}
                  />
                  {site.domains.map((d) => (
                    <Badge key={d} variant="outline" className="font-mono text-[11px]">
                      {d}
                    </Badge>
                  ))}
                  <Badge variant="outline" className="font-mono text-[11px] tabular-nums text-primary">
                    24h: {(site.requests24h ?? 0).toLocaleString()} • 30d:{" "}
                    {(site.requests30d ?? 0).toLocaleString()}
                  </Badge>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  data-testid={`integration-btn-${site.publicId}`}
                  onClick={() => setSdkModalSite(site)}
                >
                  <Code2 className="h-3.5 w-3.5 text-primary" />
                  <span>{dict.sites.integrationModal}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => {
                    setRevealSecret(false);
                    setKeysModalSite(site);
                  }}
                >
                  <KeyRound className="h-3.5 w-3.5" />
                  <span>{dict.sites.publicKey}</span>
                </Button>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => openConfigModal(site)}
                >
                  <Settings2 className="h-3.5 w-3.5" />
                  <span>{dict.common.actions}</span>
                </Button>

                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  aria-label={dict.common.delete}
                  title={dict.common.delete}
                  onClick={() => setDeleteModalSite(site)}
                >
                  <Trash2 className="h-4 w-4 text-destructive" />
                </Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
      <DataPagination
        page={page}
        pageSize={pageSize}
        totalItems={filteredSites.length}
        totalPages={Math.max(1, Math.ceil(filteredSites.length / pageSize))}
        pageSizeOptions={[9, 18, 36]}
        onPageChange={setPage}
        onPageSizeChange={(size) => {
          setPageSize(size);
          setPage(1);
        }}
      />
        </>
      )}

      {/* 1. UNIFIED CREATE SITE MODAL */}
      <SiteFormModal
        open={createOpen}
        onOpenChange={setCreateOpen}
        onCreated={(site) =>
          setSites((prev) => [site, ...prev.filter((s) => s.publicId !== site.publicId)])
        }
      />

      {/* 2. SDK INTEGRATION MODAL (@bloume/id) */}
      <Dialog
        open={Boolean(sdkModalSite)}
        onOpenChange={(open) => !open && setSdkModalSite(null)}
        title={dict.sites.integrationTitle}
        description={dict.sites.integrationDescription}
        closeLabel={dict.common.close}
      >
        {sdkModalSite ? (
          <Tabs defaultValue="npm">
            <TabsList className="h-auto w-full flex-wrap">
              <TabsTrigger value="npm">{dict.sites.tabNpm}</TabsTrigger>
              <TabsTrigger value="fp">{dict.sites.tabFpPro}</TabsTrigger>
              <TabsTrigger value="script">{dict.sites.tabScript}</TabsTrigger>
              <TabsTrigger value="node">{dict.sites.tabNode}</TabsTrigger>
            </TabsList>

            <TabsContent value="npm">
              <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/40 p-4 font-mono text-xs">
{`import { BloumeID } from "@bloume/id";

const bloumeid = new BloumeID({
  apiKey: "${sdkModalSite.publicKey}",
  endpoint: process.env.NEXT_PUBLIC_BLOUMEID_PUBLIC_URL
});

const result = await bloumeid.get();
console.log(result.visitorId, result.thumbmark, result.info.dangerLevel);`}
              </pre>
            </TabsContent>

            <TabsContent value="fp">
              <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/40 p-4 font-mono text-xs">
{`import FingerprintJS from "@bloume/id";

const fp = await FingerprintJS.load({
  apiKey: "${sdkModalSite.publicKey}",
  endpoint: process.env.NEXT_PUBLIC_BLOUMEID_PUBLIC_URL
});
const result = await fp.get({ extendedResult: true, linkedId: "user_42" });
console.log(result.visitorId, result.visitorFound, result.ipLocation);`}
              </pre>
            </TabsContent>

            <TabsContent value="script">
              <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/40 p-4 font-mono text-xs">
{`<script src="\${BLOUMEID_PUBLIC_URL}/sdk/v1/bloumeid.js"></script>
<script>
  const client = new window.BloumeID({
    apiKey: "${sdkModalSite.publicKey}",
    endpoint: "\${BLOUMEID_PUBLIC_URL}"
  });
  client.get().then((res) => console.log(res.visitorId, res.requestId));
</script>`}
              </pre>
            </TabsContent>

            <TabsContent value="node">
              <pre className="overflow-x-auto rounded-lg border border-border bg-secondary/40 p-4 font-mono text-xs">
{`import { BloumeIDServer } from "@bloume/id/server";

const server = new BloumeIDServer({
  secretKey: process.env.BLOUMEID_SECRET_KEY!,
  endpoint: process.env.BLOUMEID_PUBLIC_URL!
});

const verified = await server.verifyRequest(requestId);
if (verified.dangerLevel >= ${sdkModalSite.riskThreshold} || verified.flags.isBot) {
  throw new Error("High-risk request blocked");
}`}
              </pre>
            </TabsContent>
          </Tabs>
        ) : null}
      </Dialog>

      {/* 3. API KEYS & ROTATION MODAL */}
      <Dialog
        open={Boolean(keysModalSite)}
        onOpenChange={(open) => {
          if (!open) {
            setKeysModalSite(null);
            setRevealSecret(false);
          }
        }}
        title={keysModalSite?.name ?? dict.sites.publicKey}
        description={dict.sites.secretKeyNotice}
        closeLabel={dict.common.close}
      >
        {keysModalSite ? (
          <div className="space-y-4">
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-medium text-muted-foreground">{dict.sites.publicKey}</p>
              <CopyableMono
                value={keysModalSite.publicKey}
                copyLabel={dict.common.copy}
                copiedLabel={dict.common.copied}
              />
            </div>

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-medium text-muted-foreground">{dict.sites.secretKey}</p>
                {keysModalSite.secretKeyPlain ? (
                  <button
                    type="button"
                    onClick={() => setRevealSecret((v) => !v)}
                    className="inline-flex cursor-pointer items-center gap-1 text-xs text-primary hover:underline"
                  >
                    {revealSecret ? (
                      <EyeOff className="h-3.5 w-3.5" aria-hidden="true" />
                    ) : (
                      <Eye className="h-3.5 w-3.5" aria-hidden="true" />
                    )}
                    <span>
                      {revealSecret ? dict.migratePage.hideSecret : dict.migratePage.revealSecret}
                    </span>
                  </button>
                ) : null}
              </div>
              {revealSecret && keysModalSite.secretKeyPlain ? (
                <CopyableMono
                  value={keysModalSite.secretKeyPlain}
                  copyLabel={dict.common.copy}
                  copiedLabel={dict.common.copied}
                />
              ) : (
                <span
                  title={keysModalSite.secretKeyHint}
                  className="inline-flex max-w-full items-center break-all rounded-md border border-border/70 bg-secondary/40 px-2.5 py-1 font-mono text-xs text-muted-foreground"
                >
                  {keysModalSite.secretKeyHint}
                </span>
              )}
            </div>

            <div className="flex justify-end gap-2 border-t border-border pt-3">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={savingSite}
                onClick={() => handlePatchSite(keysModalSite.publicId, { rotateKeys: true })}
              >
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>{dict.sites.rotateKeys}</span>
              </Button>
            </div>
          </div>
        ) : null}
      </Dialog>

      {/* 4. SITE CONFIGURATION & COLLECTORS MODAL */}
      <Dialog
        open={Boolean(configModalSite)}
        onOpenChange={(open) => !open && closeConfigModal()}
        title={configModalSite?.name ?? dict.common.actions}
        description={dict.sites.collectorsTitle}
        closeLabel={dict.common.close}
      >
        {configModalSite ? (
          <form onSubmit={handleSaveConfig} aria-busy={savingSite} className="space-y-4">
            <div className="flex items-center justify-between rounded-lg border border-border bg-secondary/20 px-3 py-2">
              <span className="text-xs font-medium">{dict.sites.statusLabel}</span>
              <Switch
                checked={editIsActive}
                ariaLabel={dict.sites.statusLabel}
                onCheckedChange={setEditIsActive}
              />
            </div>

            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label htmlFor="config-site-name">{dict.sites.siteName}</Label>
                <Input
                  id="config-site-name"
                  maxLength={120}
                  value={editName}
                  onChange={(e) => setEditName(e.target.value)}
                  required
                />
              </div>
              <div className="space-y-1">
                <Label htmlFor="config-risk-threshold">{dict.sites.riskThreshold}</Label>
                <Input
                  id="config-risk-threshold"
                  type="number"
                  inputMode="numeric"
                  min={0}
                  max={5}
                  value={editThreshold}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    setEditThreshold(Number.isFinite(val) ? Math.max(0, Math.min(5, Math.round(val))) : 3);
                  }}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="config-allowed-domains">{dict.sites.allowedDomains}</Label>
              <Input
                id="config-allowed-domains"
                maxLength={2048}
                autoComplete="off"
                spellCheck={false}
                value={editDomains}
                onChange={(e) => setEditDomains(e.target.value)}
                required
              />
            </div>

            <div className="space-y-1">
              <Label htmlFor="config-webhook-url">
                {dict.sites.webhookUrl}
              </Label>
              <div className="flex flex-wrap gap-2">
                <Input
                  id="config-webhook-url"
                  type="url"
                  maxLength={2048}
                  autoComplete="off"
                  spellCheck={false}
                  value={editWebhook}
                  onChange={(e) => setEditWebhook(e.target.value)}
                  placeholder={dict.sites.webhookUrlPlaceholder}
                  className="min-w-[180px] flex-1"
                />
                {configModalSite.webhookUrl ? (
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    disabled={savingSite}
                    aria-label={dict.webhooksPage.triggerTest}
                    title={dict.webhooksPage.triggerTest}
                    onClick={() => handlePatchSite(configModalSite.publicId, { testWebhook: true })}
                  >
                    <Send className="h-3.5 w-3.5" aria-hidden="true" />
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="grid gap-2 sm:grid-cols-2">
              {(
                [
                  ["webrtc", dict.sites.collectorWebrtc],
                  ["audio", dict.sites.collectorAudio],
                  ["canvas", dict.sites.collectorCanvas],
                  ["webgl", dict.sites.collectorWebgl],
                  ["fonts", dict.sites.collectorFonts],
                ] as const
              ).map(([key, label]) => (
                <div
                  key={key}
                  className="flex min-w-0 items-center justify-between gap-2 rounded-lg border border-border bg-secondary/20 px-3 py-2"
                >
                  <span className="min-w-0 truncate text-xs">{label}</span>
                  <Switch
                    checked={configModalSite.config[key]}
                    disabled={savingSite}
                    ariaLabel={label}
                    onCheckedChange={(checked) =>
                      handlePatchSite(configModalSite.publicId, {
                        config: { ...configModalSite.config, [key]: checked },
                      })
                    }
                  />
                </div>
              ))}
            </div>

            <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:flex-wrap sm:justify-end">
              <Button type="button" variant="ghost" onClick={closeConfigModal}>
                {dict.common.cancel}
              </Button>
              <Button type="submit" disabled={savingSite}>{dict.common.save}</Button>
            </div>
          </form>
        ) : null}
      </Dialog>

      {/* 5. DELETE CONFIRMATION MODAL */}
      <Dialog
        open={Boolean(deleteModalSite)}
        onOpenChange={(open) => !open && setDeleteModalSite(null)}
        title={dict.common.delete}
        description={deleteModalSite?.name ?? ""}
        closeLabel={dict.common.close}
      >
        <div className="flex flex-col-reverse gap-2 pt-2 sm:flex-row sm:flex-wrap sm:justify-end">
          <Button type="button" variant="ghost" onClick={() => setDeleteModalSite(null)}>
            {dict.common.cancel}
          </Button>
          <Button type="button" variant="destructive" disabled={deletingSite} onClick={handleConfirmDelete}>
            <Trash2 className="h-4 w-4" aria-hidden="true" />
            <span>{dict.common.delete}</span>
          </Button>
        </div>
      </Dialog>
    </div>
  );
}
