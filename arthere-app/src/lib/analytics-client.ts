// Browser side of the first-party analytics. `track()` is safe to call from
// anywhere in client code: it silently does nothing on localhost, Vercel
// previews, admin pages, and in any browser that has opted out at /notrack.

import { classifyHref, isUntrackedPath, type EventType } from "./analytics";
import { VISIT_KEY, resolveVisit, visitFromUrl, type NewsletterVisit } from "./newsletter-visit";

export const NOTRACK_KEY = "arthere-notrack";

export interface TrackInput {
  type: EventType;
  kind: string;
  targetId?: string | null;
  /** Previous page (pageviews only). */
  source?: string | null;
  meta?: Record<string, unknown> | null;
}

function optedOut(): boolean {
  try {
    return window.localStorage.getItem(NOTRACK_KEY) === "1";
  } catch {
    return false;
  }
}

function siteIsLive(): boolean {
  const host = window.location.hostname;
  if (host === "localhost" || host === "127.0.0.1" || host === "[::1]") {
    // Escape hatch for testing the tracker itself against a dev server.
    return process.env.NEXT_PUBLIC_ANALYTICS_FORCE === "1";
  }
  return !host.endsWith(".vercel.app");
}

export function trackingEnabled(): boolean {
  if (typeof window === "undefined") return false;
  if (isUntrackedPath(window.location.pathname)) return false;
  return siteIsLive() && !optedOut();
}

/**
 * Which newsletter issue brought this tab here, if any. Kept in sessionStorage,
 * so it ends with the tab, and it names the issue, never the reader.
 */
function newsletterMeta(): (NewsletterVisit & { nlNew?: true }) | null {
  const here = visitFromUrl(window.location.pathname, window.location.search);
  try {
    const stored = JSON.parse(window.sessionStorage.getItem(VISIT_KEY) ?? "null") as NewsletterVisit | null;
    const { visit, isNew } = resolveVisit(stored, here);
    if (isNew) window.sessionStorage.setItem(VISIT_KEY, JSON.stringify(visit));
    return visit && { ...visit, ...(isNew ? { nlNew: true as const } : {}) };
  } catch {
    return here; // storage blocked: this page still counts, the next one won't
  }
}

/** A form that was sent successfully, e.g. "newsletter sign-up". */
export function trackForm(name: string): void {
  track({ type: "click", kind: "form", targetId: name });
}

export function track(input: TrackInput): void {
  if (!trackingEnabled()) return;
  const newsletter = newsletterMeta();
  const body = JSON.stringify({
    type: input.type,
    kind: input.kind,
    targetId: input.targetId ?? undefined,
    path: window.location.pathname,
    source: input.source ?? undefined,
    meta: input.meta || newsletter ? { ...input.meta, ...newsletter } : undefined,
  });
  try {
    // sendBeacon survives the page navigating away, which most clicks do.
    if (navigator.sendBeacon?.("/api/track", new Blob([body], { type: "application/json" }))) return;
    void fetch("/api/track", { method: "POST", body, headers: { "content-type": "application/json" }, keepalive: true });
  } catch {
    // Analytics must never break the page.
  }
}

/**
 * Record a click that navigates from code (not an <a>), so the tracker's
 * delegated listener can't see it — classifies where it goes the same way a
 * real link would, and notes which control sent it.
 */
export function trackNavigation(href: string, via: string): void {
  if (typeof window === "undefined") return;
  const dest = classifyHref(href, window.location.origin);
  if (dest) track({ type: "click", kind: dest.kind, targetId: dest.targetId, meta: { via } });
}
