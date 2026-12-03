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
let pending: Promise<Catalog> | null = null;
export function loadCatalog(): Promise<Catalog> {
  if (pending) return pending;
  pending = (async () => {
    let catalog: Catalog | null | undefined;
    if (!receivedStream) {
      receivedStream = true;
      const result = await waitForCatalog();
      document.getElementById("server-catalog")?.remove();
      document.getElementById("web-catalog-data")?.remove();
      if (result.error) throw new Error(result.error);
      catalog = result.catalog;
    } else {
      const response = await fetch("/api/catalog", { signal: AbortSignal.timeout(30000) });
      if (!response.ok) throw new Error(unavailable);
      catalog = await response.json();
    }
    if (!catalog || !Array.isArray(catalog.playlists)) throw new Error(unavailable);
    return catalog;
  })().finally(() => { pending = null; });
  return pending;
}
