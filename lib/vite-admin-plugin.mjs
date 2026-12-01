import { handleAdminApi } from "./admin-api.mjs";

function createMiddleware() {
  return async (req, res, next) => {
    const rawUrl = req.url || "";
    if (!rawUrl.startsWith("/api/admin")) {
      return next();
    }

    try {
      const host = req.headers.host || "localhost:5173";
      const protocol = req.headers["x-forwarded-proto"] === "https" ? "https" : "http";
      const fullUrl = `${protocol}://${host}${rawUrl}`;

      const headers = new Headers();
      for (const [key, value] of Object.entries(req.headers)) {
        if (Array.isArray(value)) {
          for (const item of value) headers.append(key, item);
        } else if (typeof value === "string") {
          headers.set(key, value);
        }
      }

      let body;
      if (req.method !== "GET" && req.method !== "HEAD") {
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(typeof chunk === "string" ? Buffer.from(chunk) : chunk);
        }
        body = Buffer.concat(chunks);
      }

      const webRequest = new Request(fullUrl, {
        method: req.method || "GET",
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
    } catch {
      res.statusCode = 500;
      res.setHeader("Content-Type", "application/json; charset=utf-8");
      res.end(JSON.stringify({ error: "Erro interno no servidor local." }));
    }
  };
}

export function meprivAdminApiPlugin() {
  const middleware = createMiddleware();
  return {
    name: "mepriv-admin-api",
    configureServer(server) {
      server.middlewares.use(middleware);
    },
    configurePreviewServer(server) {
      server.middlewares.use(middleware);
    },
  };
}
