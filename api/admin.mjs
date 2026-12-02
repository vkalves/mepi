import { handleAdminApi } from "../lib/admin-api.mjs";

export default async function handler(req, res) {
  // Support Web Fetch runtime if invoked directly with a Request instance
  if (typeof Request !== "undefined" && req instanceof Request && !res) {
    return handleAdminApi(req);
  }

  try {
    const rawHost = req.headers?.["x-forwarded-host"] || req.headers?.host || "localhost";
    const host = String(rawHost).split(",")[0].trim();
    const rawProto = req.headers?.["x-forwarded-proto"] || "https";
    const proto = String(rawProto).split(",")[0].trim();
    const rawUrl = req.url || "/api/admin";
    const fullUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `${proto}://${host}${rawUrl.startsWith("/") ? "" : "/"}${rawUrl}`;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers || {})) {
      if (key.toLowerCase() === "content-length") continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item);
      } else if (typeof value === "string") {
        headers.set(key, value);
      }
    }

    let body;
    const method = (req.method || "GET").toUpperCase();
    if (method !== "GET" && method !== "HEAD") {
      if (req.body !== undefined && req.body !== null) {
        if (Buffer.isBuffer(req.body) || typeof req.body === "string") {
          body = req.body;
        } else {
          body = JSON.stringify(req.body);
        }
      } else {
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        }
        if (chunks.length > 0) {
          body = Buffer.concat(chunks);
        }
      }
    }

    const webRequest = new Request(fullUrl, {
      method,
      headers,
      body,
    });

    const webResponse = await handleAdminApi(webRequest);
    res.statusCode = webResponse.status;

    const setCookies =
      typeof webResponse.headers.getSetCookie === "function"
        ? webResponse.headers.getSetCookie()
        : [];
    if (setCookies.length > 0) {
      res.setHeader("Set-Cookie", setCookies);
    }

    webResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() === "set-cookie") return;
      res.setHeader(key, value);
    });

    const payload = Buffer.from(await webResponse.arrayBuffer());
    res.end(payload);
  } catch (err) {
    res.statusCode = 500;
    res.setHeader("Content-Type", "application/json; charset=utf-8");
    res.end(
      JSON.stringify({
        error: "Falha ao processar solicitação na função serverless.",
        code: "HANDLER_ERROR",
      })
    );
  }
}
