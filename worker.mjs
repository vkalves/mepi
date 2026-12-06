import { handleAdminApi } from "./lib/admin-api.mjs";
import { handleCortinaRequest } from "./lib/cortina-api.mjs";

const CORTINA_CSP =
  "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self'; connect-src 'self'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

const SLUG_PATH_RE = /^\/([A-Za-z0-9_-]{2,64})$/;
const RESERVED_PATHS = new Set(["admin", "cortina", "biancay", "biancarossi", "g", "api"]);

function syncEnvToProcess(env) {
  if (typeof process === "undefined" || !process.env) return;
  process.env.CLOUDFLARE = "1";
  if (!env || typeof env !== "object") return;
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === "string" && process.env[key] === undefined) {
      process.env[key] = value;
    }
  }
}

function withHeaders(response, extraHeaders) {
  const headers = new Headers(response.headers);
  for (const [key, value] of Object.entries(extraHeaders)) {
    headers.set(key, value);
  }
  return new Response(response.body, {
    status: response.status,
    statusText: response.statusText,
    headers,
  });
}

async function fetchAsset(env, request, targetPath) {
  const targetUrl = new URL(targetPath, request.url);
  const assetRequest = new Request(targetUrl.toString(), {
    method: request.method === "HEAD" ? "HEAD" : "GET",
    headers: request.headers,
  });
  return env.ASSETS.fetch(assetRequest);
}

export default {
  async fetch(request, env) {
    syncEnvToProcess(env);

    const url = new URL(request.url);
    const { pathname } = url;

    // 1. Admin API: /api/admin and /api/admin/:action
    if (pathname === "/api/admin" || pathname.startsWith("/api/admin/")) {
      return handleAdminApi(request);
    }

    // 2. Cortina API: /api/cortina/*
    if (pathname === "/api/cortina" || pathname.startsWith("/api/cortina/")) {
      return handleCortinaRequest(request);
    }

    // 3. Public short links: /g/:slug and /api/g/:slug
    if (pathname.startsWith("/g/") || pathname.startsWith("/api/g/")) {
      const response = await handleCortinaRequest(request);
      return withHeaders(response, {
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      });
    }

    // 4. Static sub-sites
    if (pathname === "/biancay" || pathname === "/biancay/") {
      return fetchAsset(env, request, "/biancay/index.html");
    }

    if (pathname === "/biancarossi" || pathname === "/biancarossi/") {
      return fetchAsset(env, request, "/biancarossi/index.html");
    }

    // 5. Cortina admin UI + security headers
    if (pathname === "/cortina" || pathname === "/cortina/") {
      const response = await fetchAsset(env, request, "/cortina/index.html");
      return withHeaders(response, {
        "Content-Security-Policy": CORTINA_CSP,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
        "Cache-Control": "no-store",
      });
    }

    if (pathname.startsWith("/cortina/")) {
      const response = await env.ASSETS.fetch(request);
      return withHeaders(response, {
        "Content-Security-Policy": CORTINA_CSP,
        "X-Content-Type-Options": "nosniff",
        "X-Robots-Tag": "noindex, nofollow",
      });
    }

    // 6. Admin SPA route
    if (pathname === "/admin" || pathname.startsWith("/admin/")) {
      return fetchAsset(env, request, "/index.html");
    }

    // 7. Root-level short link slugs (/:slug)
    const slugMatch = pathname.match(SLUG_PATH_RE);
    if (slugMatch && !RESERVED_PATHS.has(slugMatch[1].toLowerCase())) {
      const rewrittenUrl = new URL(request.url);
      rewrittenUrl.pathname = `/api/g/${slugMatch[1]}`;
      const rewrittenRequest = new Request(rewrittenUrl.toString(), request);
      const response = await handleCortinaRequest(rewrittenRequest);
      return withHeaders(response, {
        "X-Robots-Tag": "noindex, nofollow",
        "Referrer-Policy": "no-referrer",
      });
    }

    // 8. Static assets with SPA fallback to /index.html
    const assetResponse = await env.ASSETS.fetch(request);
    if (assetResponse.status === 404 && !pathname.startsWith("/api/")) {
      return fetchAsset(env, request, "/index.html");
    }
    return assetResponse;
  },
};
