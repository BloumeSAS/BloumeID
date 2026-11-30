import { execSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const level = args.find((a) => ["patch", "minor", "major"].includes(a));
const includeSdk = args.includes("--all") || args.includes("--sdk");

if (!level) {
  console.error("Usage: node scripts/bump-version.mjs <patch|minor|major> [--all|--sdk]");
  process.exit(1);
}

function bumpSemver(version, kind) {
  const [maj = 1, min = 0, pat = 0] = version.split(".").map(Number);
  if (kind === "major") return `${maj + 1}.0.0`;
  if (kind === "minor") return `${maj}.${min + 1}.0`;
  return `${maj}.${min}.${pat + 1}`;
}

/** Lecture + écriture sur le MÊME descripteur (pas de « existe ? puis lire puis écrire » : course entre vérification et usage). */
function updateFile(filePath, transform) {
  let fd;
  try {
    fd = fs.openSync(filePath, "r+");
  } catch {
    return false;
  }
  try {
    const out = Buffer.from(transform(fs.readFileSync(fd, "utf8")), "utf8");
    fs.ftruncateSync(fd, 0);
    fs.writeSync(fd, out, 0, out.length, 0);
    return true;
  } finally {
    fs.closeSync(fd);
  }
}

function replaceInFile(filePath, replacements) {
  updateFile(filePath, (content) => replacements.reduce((c, [pattern, replacement]) => c.replace(pattern, replacement), content));
}

const rootPkgPath = path.resolve(process.cwd(), "package.json");
const webPkgPath = path.resolve(process.cwd(), "apps/web/package.json");
const rootReadmePath = path.resolve(process.cwd(), "README.md");

const rootPkg = JSON.parse(fs.readFileSync(rootPkgPath, "utf8"));
const nextAppVersion = bumpSemver(rootPkg.version, level);

for (const file of [rootPkgPath, webPkgPath]) {
  const pkg = JSON.parse(fs.readFileSync(file, "utf8"));
  pkg.version = nextAppVersion;
  fs.writeFileSync(file, JSON.stringify(pkg, null, 2) + "\n", "utf8");
}

replaceInFile(rootReadmePath, [
  [/# BloumeID v\d+\.\d+\.\d+/g, `# BloumeID v${nextAppVersion}`],
  [/badge\/version-v\d+\.\d+\.\d+/g, `badge/version-v${nextAppVersion}`],
  [/\*\*BloumeID v\d+\.\d+\.\d+\*\*/g, `**BloumeID v${nextAppVersion}**`],
]);

console.log(`Bumped BloumeID app version: ${rootPkg.version} -> ${nextAppVersion} (${level})`);

if (includeSdk) {
  const sdkPkgPath = path.resolve(process.cwd(), "packages/bloumeid/package.json");
  const sdkIndexPath = path.resolve(process.cwd(), "packages/bloumeid/src/index.ts");
  const sdkReadmePath = path.resolve(process.cwd(), "packages/bloumeid/README.md");

  let prevSdkVersion = "";
  let nextSdkVersion = "";
  const found = updateFile(sdkPkgPath, (raw) => {
    const sdkPkg = JSON.parse(raw);
    prevSdkVersion = sdkPkg.version;
    nextSdkVersion = bumpSemver(prevSdkVersion, level);
    sdkPkg.version = nextSdkVersion;
    return JSON.stringify(sdkPkg, null, 2) + "\n";
  });
  if (!found) {
    console.error("SDK package.json not found at packages/bloumeid/package.json");
    process.exit(1);
  }

  replaceInFile(sdkIndexPath, [
    [/export const SDK_VERSION = "\d+\.\d+\.\d+";/g, `export const SDK_VERSION = "${nextSdkVersion}";`],
  ]);

  replaceInFile(sdkReadmePath, [
    [/@bloume\/id v\d+\.\d+\.\d+/g, `@bloume/id v${nextSdkVersion}`],
    [/badge\/version-v\d+\.\d+\.\d+/g, `badge/version-v${nextSdkVersion}`],
  ]);

  replaceInFile(rootReadmePath, [
    [/badge\/SDK_%40bloume%2Fid-v\d+\.\d+\.\d+/g, `badge/SDK_%40bloume%2Fid-v${nextSdkVersion}`],
  ]);

  console.log(`Bumped @bloume/id SDK version: ${prevSdkVersion} -> ${nextSdkVersion} (${level})`);
  console.log("Rebuilding @bloume/id SDK...");
  execSync("pnpm --filter @bloume/id build", { stdio: "inherit" });
}
