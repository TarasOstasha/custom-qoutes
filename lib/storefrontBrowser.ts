import { readFile, writeFile } from "node:fs/promises";
import type { BrowserContext } from "playwright";

/**
 * Playwright's default automation switch, plus a hardcoded Chrome/120 user agent
 * on a newer Chromium, makes Cloudflare reject the human checkbox and reload
 * the same check. Omit `userAgent` so the browser reports its real version.
 */
export const STOREFRONT_IGNORE_DEFAULT_ARGS = ["--enable-automation"];

export const STOREFRONT_BROWSER_ARGS = ["--disable-blink-features=AutomationControlled"];

const CLOUDFLARE_COOKIE_NAMES = new Set([
  "cf_clearance",
  "__cf_bm",
  "_cfuvid",
  "__cflb",
  "__cfwaitingroom",
]);

function isStaleCloudflareCookie(name: string, domain: string): boolean {
  const normalizedName = name.toLowerCase();
  const normalizedDomain = domain.toLowerCase();
  if (!normalizedDomain.includes("xyzdisplays.com")) return false;
  return CLOUDFLARE_COOKIE_NAMES.has(normalizedName) || normalizedName.startsWith("cf_chl");
}

/**
 * Drop clearance cookies issued to the old spoofed Chrome. A mismatch loops the check.
 * Runs once per profile so a later successful pass is kept.
 */
export async function clearStaleCloudflareCookies(
  context: BrowserContext,
  profileDir: string,
): Promise<void> {
  // Keep the marker beside the profile. Chromium treats unknown files inside it as profile data.
  const markerPath = `${profileDir}.cloudflare-browser-reset`;
  try {
    await readFile(markerPath, "utf8");
    return;
  } catch {
    // First launch after the browser-identity fix.
  }

  try {
    const cookies = await context.cookies();
    const stale = cookies.filter((cookie) => isStaleCloudflareCookie(cookie.name, cookie.domain));
    for (const cookie of stale) {
      await context.clearCookies({ name: cookie.name, domain: cookie.domain }).catch(() => undefined);
    }
    if (stale.length) {
      console.log("[storefront] cleared stale Cloudflare cookies:", stale.length);
    }
    await writeFile(markerPath, "cleared spoofed chrome/120 clearance\n", "utf8");
  } catch (error) {
    console.error("[storefront] clear cloudflare cookies failed:", error);
  }
}
