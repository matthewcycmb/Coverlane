import { boot, type Catalog } from "./types";

type CatalogResult = { catalog?: Catalog | null; error?: string };
const unavailable = "The catalog is temporarily unavailable. Please retry.";

function streamedResult(): CatalogResult | null {
  // A script element can exist while its JSON is still arriving over the wire.
  if (!document.getElementById("web-catalog-ready")) return null;
  return JSON.parse(document.getElementById("web-catalog-data")?.textContent || "{}");
}

function waitForCatalog(): Promise<CatalogResult> {
  return new Promise((resolve, reject) => {
    const finish = (error?: Error, result?: CatalogResult) => {
      observer.disconnect();
      clearTimeout(timer);
      document.removeEventListener("DOMContentLoaded", check);
      if (error) reject(error);
      else resolve(result!);
    };
    const check = () => {
      try {
        const result = streamedResult();
        if (result) finish(undefined, result);
        else if (document.readyState !== "loading") finish(new Error(unavailable));
      } catch { finish(new Error(unavailable)); }
    };
    const observer = new MutationObserver(check);
    const timer = setTimeout(() => finish(new Error(unavailable)), 30000);
    observer.observe(document.documentElement, { childList: true, subtree: true });
    document.addEventListener("DOMContentLoaded", check);
    check();
  });
}

let receivedStream = !boot.streaming;
const pending = new Map<string, Promise<Catalog>>();
export function loadCatalog(scope?: string, view?: 'home'): Promise<Catalog> {
  const key = scope || (view ? '@home' : '');
  const existing = pending.get(key);
  if (existing) return existing;
  const request = (async () => {
    let catalog: Catalog | null | undefined;
    if (!scope && !receivedStream) {
      receivedStream = true;
      const result = await waitForCatalog();
      document.getElementById("server-catalog")?.remove();
      document.getElementById("web-catalog-data")?.remove();
      if (result.error) throw new Error(result.error);
      catalog = result.catalog;
    } else {
      const response = await fetch(`/api/catalog${scope ? `?username=${encodeURIComponent(scope)}` : view ? '?view=home' : ''}`, { signal: AbortSignal.timeout(30000) });
      if (scope && response.status === 404) return { scope, playlists: [] };
      if (!response.ok) throw new Error(unavailable);
      catalog = await response.json();
    }
    if (!catalog || !Array.isArray(catalog.playlists)) throw new Error(unavailable);
    return catalog;
  })().finally(() => { pending.delete(key); });
  pending.set(key, request);
  return request;
}

export function catalogCoversRoute(catalog: Catalog, route: string): boolean {
  if (!catalog.scope && !catalog.view) return true;
  const pathname = route.split("?")[0];
  if (/^\/(?:login|signup|reset|recover|auth)(?:\/|$)/.test(pathname)) return true;
  if (catalog.view === 'home') return isDiscoveryRoute(route) || /^\/leaderboard\/?$/.test(pathname);
  const creator = pathname.match(/^\/(?:artist|playlist\/artist)\/([^/]+)\/?$/)?.[1];
  return creator === catalog.scope;
}

export function isDiscoveryRoute(route: string): boolean {
  const pathname = route.split('?')[0];
  return pathname === '/' || pathname.startsWith('/mix/');
}

export function routeCreator(route: string): string | undefined {
  return route.split('?')[0].match(/^\/(?:artist|playlist\/artist)\/([a-zA-Z0-9._]{1,30})\/?$/)?.[1];
}
