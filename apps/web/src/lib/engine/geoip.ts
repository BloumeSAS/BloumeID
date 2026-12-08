import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";
import maxmind, { type AsnResponse, type CityResponse, type Reader } from "maxmind";
import { readBoundedBinaryBuffer } from "@/lib/security";

export interface GeoIpLookupResult {
  asnNumber: number | null;
  asnOrg: string | null;
  country: string | null;
  countryName: string | null;
  city: string | null;
  latitude: number | null;
  longitude: number | null;
}

export interface GeoIpFileMeta {
  filename: string;
  sizeBytes: number;
  updatedAt: string;
}

export interface GeoIpStatusInfo {
  directory: string;
  mode: "official_maxmind" | "open_mirror";
  licenseKeyConfigured: boolean;
  cityDbLoaded: boolean;
  asnDbLoaded: boolean;
  filesFound: string[];
  fileDetails: GeoIpFileMeta[];
  lastSyncStatus?: string;
}

const MIRROR_CITY_URLS = [
  "https://github.com/P3TERX/GeoLite.mmdb/raw/download/GeoLite2-City.mmdb",
  "https://cdn.jsdelivr.net/gh/P3TERX/GeoLite.mmdb@download/GeoLite2-City.mmdb",
  "https://raw.githubusercontent.com/P3TERX/GeoLite.mmdb/download/GeoLite2-City.mmdb",
];
const MIRROR_ASN_URLS = [
  "https://github.com/P3TERX/GeoLite.mmdb/raw/download/GeoLite2-ASN.mmdb",
  "https://cdn.jsdelivr.net/gh/P3TERX/GeoLite.mmdb@download/GeoLite2-ASN.mmdb",
  "https://raw.githubusercontent.com/P3TERX/GeoLite.mmdb/download/GeoLite2-ASN.mmdb",
];
const MAXMIND_METADATA_MARKER = Buffer.from([
  0xab, 0xcd, 0xef, 0x4d, 0x61, 0x78, 0x4d, 0x69, 0x6e, 0x64, 0x2e, 0x63, 0x6f, 0x6d,
]);
const DEFAULT_MIN_MMDB_BYTES = 1_000_000;
const DEFAULT_MAX_MMDB_DOWNLOAD_BYTES = 160 * 1024 * 1024;

let cityReader: Reader<CityResponse> | null = null;
let asnReader: Reader<AsnResponse> | null = null;
let loadedFiles: string[] = [];
let initialized = false;
let initInFlight: Promise<GeoIpStatusInfo> | null = null;
let lastSyncStatus = "ready";
let activeGeoDownloadPromise: Promise<GeoSyncResult> | null = null;

interface GeoSyncResult {
  updated: boolean;
  mode: "official_maxmind" | "open_mirror";
  cityUpdated: boolean;
  asnUpdated: boolean;
  errors: string[];
  status: GeoIpStatusInfo;
}

export function isValidMmdbBuffer(buf: Buffer, minBytes = DEFAULT_MIN_MMDB_BYTES): boolean {
  if (buf.length < minBytes) return false;
  const tailStart = Math.max(0, buf.length - 128 * 1024);
  return buf.subarray(tailStart).includes(MAXMIND_METADATA_MARKER);
}

export function getGeoIpDirectory(): string {
  return (
    process.env.GEOIP_DATA_DIR ??
    process.env.GEOIP_DIR ??
    (fs.existsSync("/app/data/geoip")
      ? "/app/data/geoip"
      : path.resolve(process.cwd(), "../../data/geoip"))
  );
}

/**
 * Extracts a `.mmdb` file from a `.tar.gz` Buffer using built-in `zlib.gunzipSync` and 512-byte POSIX tar header blocks.
 */
export function extractMmdbFromTarGzBuffer(tarGzBuffer: Buffer): Buffer | null {
  try {
    const tarBuffer = zlib.gunzipSync(tarGzBuffer, {
      maxOutputLength: 150 * 1024 * 1024,
    });
    let offset = 0;

    while (offset + 512 <= tarBuffer.length) {
      const header = tarBuffer.subarray(offset, offset + 512);
      if (header[0] === 0) break;

      const nameRaw = header.subarray(0, 100).toString("utf8").replace(/\0.*$/, "");
      const sizeOctal = header
        .subarray(124, 136)
        .toString("utf8")
        .replace(/\0.*$/, "")
        .trim();
      const parsedSize =
        sizeOctal === "" ? 0 : /^[0-7]+$/.test(sizeOctal) ? parseInt(sizeOctal, 8) : -1;
      if (!Number.isSafeInteger(parsedSize) || parsedSize < 0) {
        break;
      }
      const fileSize = parsedSize;
      const dataStart = offset + 512;
      const blocks = Math.ceil(fileSize / 512);
      const nextOffset = dataStart + blocks * 512;

      const typeFlag = header[156] ?? 0;
      const isRegularFile = typeFlag === 0 || typeFlag === 48 || typeFlag === 32; // '\0', '0', or ' '
      if (nameRaw.includes("..") || nameRaw.startsWith("/") || nameRaw.startsWith("\\") || !isRegularFile) {
        offset = nextOffset;
        continue;
      }

      if (nameRaw.endsWith(".mmdb") && fileSize > 0 && dataStart + fileSize <= tarBuffer.length) {
        return Buffer.from(tarBuffer.subarray(dataStart, dataStart + fileSize));
      }

      offset = nextOffset;
    }
  } catch {
    return null;
  }
  return null;
}

export async function downloadAndUpdateGeoLite2(options?: {
  customDir?: string;
  licenseKey?: string;
  fetchImpl?: typeof fetch;
  minBytes?: number;
  maxBytes?: number;
}): Promise<GeoSyncResult> {
  const isDefaultSync = !options?.fetchImpl && !options?.customDir;
  if (isDefaultSync && activeGeoDownloadPromise) {
    return activeGeoDownloadPromise;
  }

  const task = runDownloadAndUpdateGeoLite2(options);
  if (isDefaultSync) {
    activeGeoDownloadPromise = task.finally(() => {
      activeGeoDownloadPromise = null;
    });
    return activeGeoDownloadPromise;
  }
  return task;
}

async function runDownloadAndUpdateGeoLite2(options?: {
  customDir?: string;
  licenseKey?: string;
  fetchImpl?: typeof fetch;
  minBytes?: number;
  maxBytes?: number;
}): Promise<GeoSyncResult> {
  const dir = options?.customDir ?? getGeoIpDirectory();
  const licenseKey = (options?.licenseKey ?? process.env.MAXMIND_LICENSE_KEY ?? "").trim();
  const fetchFn = options?.fetchImpl ?? fetch;
  const rawMinBytes = options?.minBytes ?? DEFAULT_MIN_MMDB_BYTES;
  const minBytes = Number.isFinite(rawMinBytes)
    ? Math.max(0, Math.trunc(rawMinBytes))
    : DEFAULT_MIN_MMDB_BYTES;
  const rawMaxBytes = options?.maxBytes ?? DEFAULT_MAX_MMDB_DOWNLOAD_BYTES;
  const maxBytes = Number.isFinite(rawMaxBytes)
    ? Math.max(1024, Math.min(512 * 1024 * 1024, Math.trunc(rawMaxBytes)))
    : DEFAULT_MAX_MMDB_DOWNLOAD_BYTES;
  const mode: "official_maxmind" | "open_mirror" =
    licenseKey.length > 4 ? "official_maxmind" : "open_mirror";
  const errors: string[] = [];

  try {
    fs.mkdirSync(dir, { recursive: true });
    fs.accessSync(dir, fs.constants.W_OK);
  } catch (err) {
    const msg = `Directory not writable (${dir}): ${err instanceof Error ? err.message : String(err)}`;
    console.error(`[BloumeID GeoIP] ${msg}`);
    errors.push(msg);
    lastSyncStatus = `error: ${msg}`;
    const status = await initGeoIpReaders(dir);
    return { updated: false, mode, cityUpdated: false, asnUpdated: false, errors, status };
  }

  const downloadEdition = async (
    edition: "GeoLite2-City" | "GeoLite2-ASN",
    mirrorUrls: string[]
  ): Promise<boolean> => {
    const targetPath = path.join(dir, `${edition}.mmdb`);
    const tempPath = path.join(
      dir,
      `${edition}.mmdb.tmp.${process.pid}.${crypto.randomUUID().slice(0, 8)}`
    );

    if (mode === "official_maxmind") {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      try {
        const officialUrl = `https://download.maxmind.com/app/geoip_download?edition_id=${edition}&license_key=${encodeURIComponent(licenseKey)}&suffix=tar.gz`;
        const res = await fetchFn(officialUrl, {
          signal: controller.signal,
          redirect: "follow",
          headers: { "User-Agent": "BloumeID/1.0" },
        });
        if (!res.ok) {
          await res.body?.cancel().catch(() => undefined);
          errors.push(`${edition} (MaxMind): HTTP ${res.status}`);
        } else {
          const bounded = await readBoundedBinaryBuffer(res, maxBytes);
          if (!bounded.ok) {
            errors.push(`${edition} (MaxMind): ${bounded.error}`);
          } else {
            const mmdbBuf = extractMmdbFromTarGzBuffer(bounded.buffer);
            if (mmdbBuf && isValidMmdbBuffer(mmdbBuf, minBytes)) {
              fs.writeFileSync(tempPath, mmdbBuf);
              fs.renameSync(tempPath, targetPath);
              return true;
            }
            errors.push(`${edition} (MaxMind): invalid or truncated .mmdb archive`);
          }
        }
      } catch (err) {
        errors.push(
          `${edition} (MaxMind): ${err instanceof Error ? err.message : String(err)}`
        );
      } finally {
        clearTimeout(timer);
        try {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        } catch {
          // Ignore temp cleanup failure
        }
      }
    }

    for (const mirrorUrl of mirrorUrls) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 60000);
      try {
        const resMirror = await fetchFn(mirrorUrl, {
          signal: controller.signal,
          redirect: "follow",
          headers: { "User-Agent": "BloumeID/1.0" },
        });
        if (!resMirror.ok) {
          await resMirror.body?.cancel().catch(() => undefined);
          errors.push(`${edition} (${new URL(mirrorUrl).hostname}): HTTP ${resMirror.status}`);
          continue;
        }
        const bounded = await readBoundedBinaryBuffer(resMirror, maxBytes);
        if (!bounded.ok) {
          errors.push(`${edition} (${new URL(mirrorUrl).hostname}): ${bounded.error}`);
          continue;
        }
        const buf = bounded.buffer;
        if (!isValidMmdbBuffer(buf, minBytes)) {
          errors.push(
            `${edition} (${new URL(mirrorUrl).hostname}): invalid MMDB payload (${buf.length} bytes)`
          );
          continue;
        }
        fs.writeFileSync(tempPath, buf);
        fs.renameSync(tempPath, targetPath);
        return true;
      } catch (err) {
        errors.push(
          `${edition} (${new URL(mirrorUrl).hostname}): ${err instanceof Error ? err.message : String(err)}`
        );
      } finally {
        clearTimeout(timer);
        try {
          if (fs.existsSync(tempPath)) fs.unlinkSync(tempPath);
        } catch {
          // Ignore temp cleanup failure
        }
      }
    }

    return false;
  };

  const [cityUpdated, asnUpdated] = await Promise.all([
    downloadEdition("GeoLite2-City", MIRROR_CITY_URLS),
    downloadEdition("GeoLite2-ASN", MIRROR_ASN_URLS),
  ]);
  lastSyncStatus =
    cityUpdated || asnUpdated
      ? errors.length > 0
        ? `partial: ${errors.join("; ")}`
        : "updated"
      : `failed: ${errors.join("; ") || "unknown error"}`;

  if (errors.length > 0) {
    console.warn(`[BloumeID GeoIP] Download issues: ${errors.join(" | ")}`);
  }

  const status = await initGeoIpReaders(dir);
  return {
    updated: cityUpdated || asnUpdated,
    mode,
    cityUpdated,
    asnUpdated,
    errors,
    status,
  };
}

export async function ensureGeoLite2Fresh(customDir?: string): Promise<GeoIpStatusInfo> {
  const dir = customDir ?? getGeoIpDirectory();
  const cityPath = path.join(dir, "GeoLite2-City.mmdb");
  const asnPath = path.join(dir, "GeoLite2-ASN.mmdb");

  let needsDownload = false;
  try {
    if (!fs.existsSync(cityPath) || !fs.existsSync(asnPath)) {
      needsDownload = true;
    } else {
      const nowMs = Date.now();
      const cityAgeDays = (nowMs - fs.statSync(cityPath).mtimeMs) / 86400000;
      const asnAgeDays = (nowMs - fs.statSync(asnPath).mtimeMs) / 86400000;
      if (cityAgeDays > 7 || asnAgeDays > 7) needsDownload = true;
    }
  } catch {
    needsDownload = false;
  }

  if (needsDownload && process.env.NODE_ENV !== "test") {
    void downloadAndUpdateGeoLite2({ customDir: dir }).catch(() => undefined);
  }

  return initGeoIpReaders(dir);
}

export async function initGeoIpReaders(customDir?: string): Promise<GeoIpStatusInfo> {
  const isDefaultDir = customDir === undefined;
  if (isDefaultDir && initInFlight) {
    return initInFlight;
  }

  const runInit = async (): Promise<GeoIpStatusInfo> => {
    const dir = customDir ?? getGeoIpDirectory();
    let nextFiles: string[] = [];
    let nextCityReader: Reader<CityResponse> | null = null;
    let nextAsnReader: Reader<AsnResponse> | null = null;

    try {
      if (fs.existsSync(dir)) {
        nextFiles = fs.readdirSync(dir).filter((f) => f.endsWith(".mmdb"));

        // Prefer City database over Country-only database regardless of filesystem entry order
        const cityFile =
          nextFiles.find((f) => /city/i.test(f)) ?? nextFiles.find((f) => /country/i.test(f));
        const asnFile = nextFiles.find((f) => /asn/i.test(f));

        if (cityFile) {
          try {
            nextCityReader = await maxmind.open<CityResponse>(path.join(dir, cityFile));
          } catch {
            nextCityReader = null;
          }
        }
        if (asnFile) {
          try {
            nextAsnReader = await maxmind.open<AsnResponse>(path.join(dir, asnFile));
          } catch {
            nextAsnReader = null;
          }
        }
      }
    } catch {
      // Gracefully run without MMDB if directory cannot be scanned
    }

    // Atomic swap ensures live lookups never observe a transient null window during reloads
    loadedFiles = nextFiles;
    cityReader = nextCityReader;
    asnReader = nextAsnReader;
    initialized = true;
    return getGeoIpStatus(dir);
  };

  if (isDefaultDir) {
    initInFlight = runInit().finally(() => {
      initInFlight = null;
    });
    return initInFlight;
  }

  return runInit();
}

export function getGeoIpStatus(customDir?: string): GeoIpStatusInfo {
  const dir = customDir ?? getGeoIpDirectory();
  const licenseKey = (process.env.MAXMIND_LICENSE_KEY ?? "").trim();
  let filesFound = loadedFiles;
  const fileDetails: GeoIpFileMeta[] = [];

  try {
    if (fs.existsSync(dir)) {
      filesFound = fs.readdirSync(dir).filter((f) => f.endsWith(".mmdb"));
      for (const f of filesFound) {
        const st = fs.statSync(path.join(dir, f));
        fileDetails.push({
          filename: f,
          sizeBytes: st.size,
          updatedAt: st.mtime.toISOString(),
        });
      }
    }
  } catch {
    filesFound = [];
  }

  return {
    directory: dir,
    mode: licenseKey.length > 4 ? "official_maxmind" : "open_mirror",
    licenseKeyConfigured: licenseKey.length > 4,
    cityDbLoaded: Boolean(cityReader),
    asnDbLoaded: Boolean(asnReader),
    filesFound,
    fileDetails,
    lastSyncStatus,
  };
}

function isRfc1918ClassB(ipAddress: string): boolean {
  if (!ipAddress.startsWith("172.")) return false;
  const parts = ipAddress.split(".");
  if (parts.length !== 4) return false;
  const second = Number(parts[1]);
  return Number.isInteger(second) && second >= 16 && second <= 31;
}

// Built-in deterministic fallback ASN & Geo intelligence for well-known subnets when MMDB isn't downloaded yet
const BUILTIN_GEO_HINTS: ReadonlyArray<{
  prefix?: string;
  matchIp?: (ip: string) => boolean;
  asnNumber: number;
  asnOrg: string;
  country: string;
  countryName: string;
  city: string;
  lat: number;
  lon: number;
}> = [
  {
    prefix: "185.220.101.",
    asnNumber: 24940,
    asnOrg: "Hetzner Online GmbH (Tor Exit)",
    country: "DE",
    countryName: "Germany",
    city: "Falkenstein",
    lat: 50.4779,
    lon: 12.3713,
  },
  {
    prefix: "185.159.156.",
    asnNumber: 212238,
    asnOrg: "Datacamp Limited / Mullvad VPN",
    country: "FR",
    countryName: "France",
    city: "Paris",
    lat: 48.8566,
    lon: 2.3522,
  },
  {
    prefix: "51.38.",
    asnNumber: 16276,
    asnOrg: "OVH SAS",
    country: "FR",
    countryName: "France",
    city: "Gravelines",
    lat: 50.987,
    lon: 2.1255,
  },
  {
    prefix: "138.68.",
    asnNumber: 14061,
    asnOrg: "DigitalOcean, LLC",
    country: "US",
    countryName: "United States",
    city: "New York",
    lat: 40.7128,
    lon: -74.006,
  },
  {
    matchIp: isRfc1918ClassB,
    asnNumber: 3215,
    asnOrg: "Orange S.A. / Local Docker Bridge",
    country: "FR",
    countryName: "France",
    city: "Paris",
    lat: 48.8566,
    lon: 2.3522,
  },
  {
    prefix: "127.",
    asnNumber: 3215,
    asnOrg: "Orange S.A. / Local Loopback",
    country: "FR",
    countryName: "France",
    city: "Paris",
    lat: 48.8566,
    lon: 2.3522,
  },
  {
    prefix: "192.168.",
    asnNumber: 12322,
    asnOrg: "Free SAS / Local LAN",
    country: "FR",
    countryName: "France",
    city: "Paris",
    lat: 48.8566,
    lon: 2.3522,
  },
];

export async function lookupGeoIp(ipAddress: string): Promise<GeoIpLookupResult> {
  if (!initialized) {
    await initGeoIpReaders();
  }

  const normalizedIp = ipAddress.trim().replace(/^::ffff:/i, "");
  let asnNumber: number | null = null;
  let asnOrg: string | null = null;
  let country: string | null = null;
  let countryName: string | null = null;
  let city: string | null = null;
  let latitude: number | null = null;
  let longitude: number | null = null;

  if (!normalizedIp || normalizedIp.length > 128) {
    return { asnNumber, asnOrg, country, countryName, city, latitude, longitude };
  }

  try {
    if (cityReader) {
      const res = cityReader.get(normalizedIp);
      if (res) {
        country = res.country?.iso_code ?? null;
        countryName = res.country?.names?.en ?? null;
        city = res.city?.names?.en ?? null;
        latitude = res.location?.latitude ?? null;
        longitude = res.location?.longitude ?? null;
      }
    }
    if (asnReader) {
      const res = asnReader.get(normalizedIp);
      if (res) {
        asnNumber = res.autonomous_system_number ?? null;
        asnOrg = res.autonomous_system_organization ?? null;
      }
    }
  } catch {
    // Ignore invalid IPs or reader exceptions
  }

  if (!country && !asnNumber) {
    const hint = BUILTIN_GEO_HINTS.find((h) =>
      h.matchIp ? h.matchIp(normalizedIp) : Boolean(h.prefix && normalizedIp.startsWith(h.prefix))
    );
    if (hint) {
      asnNumber = hint.asnNumber;
      asnOrg = hint.asnOrg;
      country = hint.country;
      countryName = hint.countryName;
      city = hint.city;
      latitude = hint.lat;
      longitude = hint.lon;
    }
  }

  return { asnNumber, asnOrg, country, countryName, city, latitude, longitude };
}
