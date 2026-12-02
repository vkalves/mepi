import { handleCortinaRequest } from './cortina-api.mjs';

export default async function handler(req, res) {
  if (typeof Request !== 'undefined' && req instanceof Request && !res) {
    return handleCortinaRequest(req);
  }

  try {
    const rawHost = req.headers?.['x-forwarded-host'] || req.headers?.host || 'localhost';
    const host = String(rawHost).split(',')[0].trim();
    const rawProto = req.headers?.['x-forwarded-proto'] || 'https';
    const proto = String(rawProto).split(',')[0].trim();
    const rawUrl = req.url || '/';
    const fullUrl = /^https?:\/\//i.test(rawUrl)
      ? rawUrl
      : `${proto}://${host}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;

    const headers = new Headers();
    for (const [key, value] of Object.entries(req.headers || {})) {
      if (key.toLowerCase() === 'content-length') continue;
      if (Array.isArray(value)) {
        for (const item of value) headers.append(key, item);
      } else if (typeof value === 'string') {
        headers.set(key, value);
      }
    }

    let body;
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'HEAD') {
      if (req.body !== undefined && req.body !== null) {
        body = Buffer.isBuffer(req.body) || typeof req.body === 'string'
          ? req.body
          : JSON.stringify(req.body);
      } else {
        const chunks = [];
        for await (const chunk of req) {
          chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
        }
        if (chunks.length > 0) body = Buffer.concat(chunks);
      }
    }

    const webRequest = new Request(fullUrl, { method, headers, body });
    const webResponse = await handleCortinaRequest(webRequest);

    res.statusCode = webResponse.status;
    webResponse.headers.forEach((value, key) => {
      if (key.toLowerCase() !== 'set-cookie') res.setHeader(key, value);
    });
    res.end(Buffer.from(await webResponse.arrayBuffer()));
  } catch {
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: 'Falha ao processar a solicitação.', code: 'HANDLER_ERROR' }));
  }
}
