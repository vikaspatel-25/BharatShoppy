/**
 * Multi-Tenant Domain & Subdomain Utilities for BharatShopy
 * Handles wildcard subdomains (*.bharatshopy.com, *.localhost, *.lvh.me)
 * and path-based routing (/shop/:id) with strict context isolation.
 */

const RESERVED_SUBDOMAINS = new Set([
  "www",
  "app",
  "api",
  "admin",
  "mail",
  "cdn",
  "staging",
  "preview",
  "bharatshopy",
]);

/**
 * Extracts tenant subdomain from a given hostname or window.location.hostname
 * Supports:
 * - Production: "vastra-heritage.bharatshopy.com" -> "vastra-heritage"
 * - Localhost dev: "vastra-heritage.localhost" -> "vastra-heritage"
 * - lvh.me dev: "vastra-heritage.lvh.me" -> "vastra-heritage"
 * - Query parameter fallback for easy testing on standard localhost:5173:
 *   "localhost:5173/?tenant=vastra-heritage" -> "vastra-heritage"
 */
export function getTenantSubdomain(hostnameOverride, searchOverride) {
  if (!hostnameOverride && typeof window === "undefined") {
    return null;
  }

  const host = (
    hostnameOverride ||
    (typeof window !== "undefined" ? window.location.hostname : "") ||
    ""
  )
    .trim()
    .toLowerCase();

  const cleanHost = host.split(":")[0];

  // Check URL query override (?tenant=slug) strictly for local dev testing:
  // Allowed only when in dev build (import.meta.env?.DEV) or on local development hosts (localhost / lvh.me / 127.0.0.1)
  const isDevBuild =
    typeof import.meta !== "undefined" &&
    typeof import.meta.env !== "undefined" &&
    Boolean(import.meta.env.DEV);
  const isLocalHost =
    cleanHost === "localhost" ||
    cleanHost.endsWith(".localhost") ||
    cleanHost === "lvh.me" ||
    cleanHost.endsWith(".lvh.me") ||
    cleanHost === "127.0.0.1";

  if (isDevBuild || isLocalHost) {
    const search =
      searchOverride !== undefined
        ? searchOverride
        : typeof window !== "undefined"
          ? window.location?.search
          : null;
    if (search) {
      const urlParams = new URLSearchParams(search);
      const queryTenant = urlParams.get("tenant");
      if (queryTenant && queryTenant.trim()) {
        return queryTenant.trim().toLowerCase();
      }
    }
  }

  // Ignore bare IP addresses
  if (/^(\d{1,3}\.){3}\d{1,3}$/.test(cleanHost)) {
    return null;
  }

  // Handle localhost subdomains: "shop.localhost"
  if (cleanHost.endsWith(".localhost")) {
    const parts = cleanHost.split(".");
    if (parts.length >= 2 && !RESERVED_SUBDOMAINS.has(parts[0])) {
      return parts[0];
    }
    return null;
  }

  // Handle lvh.me subdomains: "shop.lvh.me"
  if (cleanHost.endsWith(".lvh.me")) {
    const parts = cleanHost.split(".");
    if (parts.length >= 3 && !RESERVED_SUBDOMAINS.has(parts[0])) {
      return parts[0];
    }
    return null;
  }

  // Handle production bharatshopy.com subdomains: "shop.bharatshopy.com"
  if (cleanHost.endsWith(".bharatshopy.com")) {
    const parts = cleanHost.split(".");
    if (parts.length >= 3 && !RESERVED_SUBDOMAINS.has(parts[0])) {
      return parts[0];
    }
    return null;
  }

  // All other platform hosts (including *.vercel.app) are marketplace hosts
  return null;
}

/**
 * Checks if the current page should be rendered in Isolated Tenant mode.
 * True when running on a tenant subdomain, when "?isolated=true" is set,
 * or when accessing via dedicated /shop/ path.
 */
export function isIsolatedTenantMode() {
  if (typeof window === "undefined") return false;

  const subdomain = getTenantSubdomain();
  if (subdomain) return true;

  const urlParams = new URLSearchParams(window.location.search);
  if (urlParams.get("isolated") === "true") return true;

  if (window.location.pathname.startsWith("/shop/")) return true;

  return false;
}

/**
 * Store subdomains (*.bharatshopy.com) have no certificate yet (CLAUDE.md Q9), so in
 * production a shared link must use the marketplace path. Set VITE_STORE_SUBDOMAINS_LIVE=true
 * once https://anystore.bharatshopy.com opens securely.
 */
export function storeSubdomainsLive() {
  return import.meta.env?.VITE_STORE_SUBDOMAINS_LIVE === "true";
}

/**
 * Builds the canonical shareable URL for a store/tenant: the subdomain where it works,
 * otherwise the marketplace path link.
 */
export function getTenantStoreUrl(store, isLocalMode = false) {
  if (!store) return "";

  const identifier = store.subdomain || store.slug || store._id;
  if (!identifier) return "";
  const pathId = store.slug || store.subdomain || store._id;

  if (typeof window === "undefined") {
    return storeSubdomainsLive() ? `https://${identifier}.bharatshopy.com` : `https://www.bharatshopy.com/shop/${pathId}`;
  }

  const host = window.location.hostname;
  const port = window.location.port ? `:${window.location.port}` : "";
  const protocol = window.location.protocol;

  // Local testing support:
  if (host === "localhost" || host.endsWith(".localhost") || isLocalMode) {
    return `${protocol}//${identifier}.localhost${port}`;
  }

  if (host.endsWith("lvh.me")) {
    return `${protocol}//${identifier}.lvh.me${port}`;
  }

  // If in production or custom domain:
  if (host.includes("bharatshopy.com")) {
    const baseDomain = host.split(".").slice(-2).join(".");
    if (storeSubdomainsLive()) return `https://${identifier}.${baseDomain}`;
    return `https://www.${baseDomain}/shop/${pathId}`;
  }

  // Universal path fallback
  return `${window.location.origin}/shop/${pathId}`;
}

/**
 * Builds a URL pointing to the marketplace host for a given path.
 * When called on a tenant subdomain, resolves to the apex/marketplace host.
 */
export function getMarketplaceUrl(path = "/") {
  const cleanPath = path.startsWith("/") ? path : `/${path}`;
  if (typeof window === "undefined") {
    return `https://www.bharatshopy.com${cleanPath}`;
  }
  const host = window.location.hostname;
  const port = window.location.port ? `:${window.location.port}` : "";
  const protocol = window.location.protocol;

  if (host === "localhost" || host.endsWith(".localhost")) {
    return `${protocol}//localhost${port}${cleanPath}`;
  }
  if (host === "lvh.me" || host.endsWith(".lvh.me")) {
    return `${protocol}//lvh.me${port}${cleanPath}`;
  }
  if (host.includes("bharatshopy.com")) {
    return `https://www.bharatshopy.com${cleanPath}`;
  }
  return `${window.location.origin}${cleanPath}`;
}
