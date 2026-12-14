import { useEffect } from "react";
import { describePage } from "../lib/page-meta.mjs";
import { boot, type Catalog } from "./types";

export function usePageMetadata(catalog: Catalog, route: string) {
  useEffect(() => {
    const url = new URL(route, location.origin);
    const page = describePage(catalog, url.pathname, url.search, boot.config.siteUrl);
    document.title = page.title;
    const meta = (attribute: "name" | "property", name: string, content: string) => {
      let element = document.head.querySelector<HTMLMetaElement>(`meta[${attribute}="${name}"]`);
      if (!element) {
        element = document.createElement("meta");
        element.setAttribute(attribute, name);
        document.head.append(element);
      }
      element.content = content;
    };
    meta("name", "description", page.description);
    meta("name", "robots", page.robots);
    meta("property", "og:title", page.title);
    meta("property", "og:description", page.description);
    meta("property", "og:url", page.canonical);
    meta("name", "twitter:title", page.title);
    meta("name", "twitter:description", page.description);
    const image = page.artist?.avatar
      ? `${boot.config.apiOrigin}/media/${encodeURIComponent(page.artist.avatar)}`
      : `${boot.config.siteUrl}/assets/coverlane-v2.png`;
    const alt = page.artist ? `${page.artist.name} on Coverlane` : "Coverlane — music covers and creators";
    meta("property", "og:image", image);
    meta("property", "og:image:alt", alt);
    meta("name", "twitter:image", image);
    meta("name", "twitter:image:alt", alt);
    const canonical = document.head.querySelector<HTMLLinkElement>('link[rel="canonical"]');
    if (canonical) canonical.href = page.canonical;
    // Server schema belongs to its original page; don't carry it into another SPA route.
    const schema = document.getElementById("page-schema");
    if (schema && schema.dataset.canonical !== page.canonical) schema.remove();
  }, [catalog, route]);
}
