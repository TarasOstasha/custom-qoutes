/**
 * Stage only the Chromium build this Playwright version launches.
 * Electron extraResources copies build/ms-playwright into the installer.
 */
const { spawnSync } = require("node:child_process");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");

const root = path.resolve(__dirname, "..");
const browsersPath = path.join(root, "build", "ms-playwright");
const browsersJson = require(path.join(root, "node_modules", "playwright-core", "browsers.json"));

const wantedNames = new Set(["chromium", "chromium-headless-shell", "ffmpeg"]);

function browserDirName(browser) {
  return `${browser.name.replace(/-/g, "_")}-${browser.revision}`;
}

const keepDirs = browsersJson.browsers
  .filter((browser) => wantedNames.has(browser.name))
  .map(browserDirName);

function defaultBrowsersPath() {
  if (process.platform === "win32") {
    const localAppData = process.env.LOCALAPPDATA || path.join(os.homedir(), "AppData", "Local");
    return path.join(localAppData, "ms-playwright");
  }
  if (process.platform === "darwin") {
    return path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  }
  return path.join(os.homedir(), ".cache", "ms-playwright");
}

function copyFromCache(sourceRoot) {
  for (const dirName of keepDirs) {
    const source = path.join(sourceRoot, dirName);
    if (!fs.existsSync(source)) return false;
  }
  fs.rmSync(browsersPath, { recursive: true, force: true });
  fs.mkdirSync(browsersPath, { recursive: true });
  for (const dirName of keepDirs) {
    fs.cpSync(path.join(sourceRoot, dirName), path.join(browsersPath, dirName), { recursive: true });
    console.log(`Copied ${dirName}`);
  }
  return true;
}

function installChromium() {
  fs.mkdirSync(browsersPath, { recursive: true });
  const cli = path.join(root, "node_modules", "playwright", "cli.js");
  const result = spawnSync(process.execPath, [cli, "install", "chromium"], {
    cwd: root,
    stdio: "inherit",
    env: { ...process.env, PLAYWRIGHT_BROWSERS_PATH: browsersPath },
  });
  if (result.status !== 0) {
    process.exit(result.status ?? 1);
  }
  for (const entry of fs.readdirSync(browsersPath, { withFileTypes: true })) {
    if (!entry.isDirectory() || keepDirs.includes(entry.name)) continue;
    fs.rmSync(path.join(browsersPath, entry.name), { recursive: true, force: true });
    console.log(`Removed unused browser directory ${entry.name}`);
  }
}

if (!copyFromCache(defaultBrowsersPath())) {
  console.log("Chromium for this Playwright version is not in the local cache. Installing it.");
  installChromium();
}

console.log(`Playwright browsers staged: ${keepDirs.join(", ")}`);
