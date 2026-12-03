import {
  ApiError,
  callSupabaseRpc,
  getSupabaseConfig,
  readSessionToken,
} from './admin-api.mjs';
import {
  cleanText,
  clientIp,
  countryCode,
  generateSlug,
  hashIp,
  isValidSlug,
  normalizeCountries,
  normalizeDestination,
  normalizeDevices,
  normalizeHttpUrl,
  parseUserAgent,
  referrerHost,
  toBoolean,
} from './cortina-core.mjs';
import {
  renderDeeplinkPage,
  renderNotFoundPage,
  renderPixelPage,
} from './cortina-templates.mjs';

const UUID_PATTERN = '[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}';
const RESERVED_SLUGS = new Set(['admin', 'cortina', 'biancay', 'biancarossi', 'g', 'api']);
const MAX_JSON_BYTES = 3_800_000;
const TIMEZONE = () => process.env.CORTINA_TIMEZONE || 'America/Sao_Paulo';

function timezone() {
  return TIMEZONE();
}

function baseUrl(request) {
  const configured = (process.env.PUBLIC_BASE_URL || '').replace(/\/$/, '');
  return configured || new URL(request.url).origin;
}

function jsonResponse(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

async function readJsonBody(request) {
  const size = Number(request.headers.get('content-length') || 0);
  if (size > MAX_JSON_BYTES) throw new ApiError(413, 'Os dados enviados excedem o limite permitido.');
  try {
    return await request.json();
  } catch {
    throw new ApiError(400, 'Os dados enviados não são válidos.');
  }
}

function normalizeHost(host) {
  return String(host || '')
    .trim()
    .toLowerCase()
    .replace(/^www\./, '');
}

function validateSameOrigin(request) {
  const origin = request.headers.get('origin');
  if (!origin) return;
  try {
    const requestUrl = new URL(request.url);
    const originUrl = new URL(origin);
    const forwardedHost = (request.headers.get('x-forwarded-host') || requestUrl.host)
      .split(',')[0]
      .trim();
    const allowed = new Set([normalizeHost(requestUrl.host), normalizeHost(forwardedHost)]);
    if (!allowed.has(normalizeHost(originUrl.host))) {
      throw new ApiError(403, 'A origem desta solicitação não foi autorizada.');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    throw new ApiError(400, 'Origem da solicitação inválida.');
  }
}

function csvCell(value) {
  return `"${String(value ?? '').replace(/"/g, '""')}"`;
}

function csvDate(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return String(value || '');
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      timeZone: timezone(),
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

function shortLink(request, slug) {
  return `${baseUrl(request)}/${encodeURIComponent(slug)}`;
}

function publicHtml(html, status = 200, head = false) {
  return new Response(head ? null : html, {
    status,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}

function publicRedirect(url, head = false) {
  return new Response(null, {
    status: 302,
    headers: {
      Location: url,
      'Cache-Control': 'no-store',
      'X-Robots-Tag': 'noindex, nofollow',
      'Referrer-Policy': 'no-referrer',
    },
  });
}

async function callRpc(config, name, params) {
  try {
    return await callSupabaseRpc(config, name, params);
  } catch (error) {
    const message = String(error?.message || '');
    if (/unauthorized/i.test(message)) {
      throw new ApiError(401, 'Entre na sua conta para continuar.');
    }
    if (/not_found/i.test(message)) {
      throw new ApiError(404, 'Link não encontrado.');
    }
    if (/duplicate key|already exists|cortina_links_slug_key/i.test(message)) {
      throw new ApiError(409, 'Este slug já está em uso.');
    }
    if (/invalid_/i.test(message)) {
      throw new ApiError(400, 'Os dados do link não são válidos.');
    }
    throw error;
  }
}

function cleanTargets(value) {
  if (value === undefined || value === null) return [];
  if (!Array.isArray(value)) throw new ApiError(400, 'As rotas precisam ser enviadas em uma lista.');
  if (value.length > 20) throw new ApiError(400, 'Use no máximo 20 rotas por link.');
  return value.map((target, index) => {
    const url = normalizeDestination(target?.url);
    if (!url) throw new ApiError(400, `Rota #${index + 1}: destino inválido.`);
    const fallbackRaw = cleanText(target?.fallback, 2048);
    const fallback = fallbackRaw ? normalizeHttpUrl(fallbackRaw) : '';
    if (fallbackRaw && !fallback) throw new ApiError(400, `Rota #${index + 1}: fallback inválido.`);
    const parsedWeight = Number.parseInt(target?.weight, 10);
    const weight = Number.isFinite(parsedWeight) ? Math.min(1000, Math.max(1, parsedWeight)) : 100;
    return {
      url,
      fallback,
      weight,
      countries: normalizeCountries(target?.countries),
      devices: normalizeDevices(target?.devices),
    };
  });
}

function cleanLinkInput(input, isCreate) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    throw new ApiError(400, 'Os dados do link não são válidos.');
  }

  const rawSlug = cleanText(input.slug, 64).toLowerCase();
  const slug = rawSlug || (isCreate ? generateSlug() : '');
  if (!isValidSlug(slug)) {
    throw new ApiError(400, 'Slug inválido. Use 2 a 64 caracteres: letras minúsculas, números, - e _.');
  }
  if (RESERVED_SLUGS.has(slug)) {
    throw new ApiError(400, 'Este slug é reservado pelo site. Escolha outro.');
  }

  const defaultUrl = normalizeDestination(input.default_url);
  if (!defaultUrl) {
    throw new ApiError(400, 'O destino principal precisa ser uma URL http(s) ou tg:// válida.');
  }

  const fallbackRaw = cleanText(input.fallback_url, 2048);
  const fallbackUrl = fallbackRaw ? normalizeHttpUrl(fallbackRaw) : '';
  if (fallbackRaw && !fallbackUrl) {
    throw new ApiError(400, 'O fallback precisa ser uma URL http(s) válida.');
  }

  const safeRaw = cleanText(input.safe_url, 2048);
  const safeUrl = safeRaw ? normalizeHttpUrl(safeRaw) : '';
  if (safeRaw && !safeUrl) {
    throw new ApiError(400, 'A URL de decoy precisa ser uma URL http(s) válida.');
  }

  const ogImageRaw = cleanText(input.og_image, 2048);
  const ogImage = ogImageRaw ? normalizeHttpUrl(ogImageRaw) : '';
  if (ogImageRaw && !ogImage) {
    throw new ApiError(400, 'A imagem OG precisa ser uma URL http(s) válida.');
  }

  const mode = ['redirect', 'pixel', 'deeplink'].includes(input.mode) ? input.mode : 'redirect';

  return {
    fields: {
      slug,
      title: cleanText(input.title, 120),
      status: toBoolean(input.status, true),
      mode,
      default_url: defaultUrl,
      fallback_url: fallbackUrl,
      safe_url: safeUrl,
      decoy_bots: toBoolean(input.decoy_bots, true),
      pixels: typeof input.pixels === 'string' ? input.pixels.slice(0, 20000) : '',
      og_title: cleanText(input.og_title, 120),
      og_description: cleanText(input.og_description, 300),
      og_image: ogImage,
    },
    targets: cleanTargets(input.targets),
  };
}

async function handlePublic(request, slug) {
  const config = getSupabaseConfig();
  if (!config) {
    return publicHtml(renderNotFoundPage(), 503, request.method === 'HEAD');
  }

  const userAgent = String(request.headers.get('user-agent') || '').slice(0, 512);
  const meta = parseUserAgent(userAgent);
  const head = request.method === 'HEAD';

  let data;
  try {
    data = await callSupabaseRpc(config, 'cortina_resolve', {
      p_slug: String(slug || '').toLowerCase(),
      p_country: countryCode(request),
      p_device: meta.device,
      p_is_bot: meta.bot,
      p_ip_hash: hashIp(clientIp(request)),
      p_os: meta.os,
      p_browser: meta.browser,
      p_referrer: referrerHost(request),
      p_user_agent: userAgent,
    });
  } catch {
    return publicHtml(
      '<!doctype html><meta charset="utf-8"><title>Indisponível</title><p>O encurtador está temporariamente indisponível.</p>',
      503,
      head,
    );
  }

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return publicHtml(renderNotFoundPage(), 404, head);
  }

  const url = normalizeDestination(data.url);
  if (!url) return publicHtml(renderNotFoundPage(), 404, head);

  if (data.mode === 'pixel') {
    return publicHtml(renderPixelPage(data, url), 200, head);
  }
  if (data.mode === 'deeplink' || url.startsWith('tg://')) {
    return publicHtml(renderDeeplinkPage(data, url, data.fallback_url || ''), 200, head);
  }
  return publicRedirect(url, head);
}

async function handleAdmin(request, config, pathname) {
  const method = request.method;
  const token = readSessionToken(request);

  if (pathname === '/api/cortina/session' && method === 'GET') {
    if (!token) return jsonResponse({ user: null, baseUrl: baseUrl(request) });
    const result = await callSupabaseRpc(config, 'admin_get_session', { p_token: token });
    return jsonResponse({ user: result?.user || null, baseUrl: baseUrl(request) });
  }

  if (!token) throw new ApiError(401, 'Entre na sua conta para continuar.');

  if (pathname === '/api/cortina/overview' && method === 'GET') {
    const data = await callRpc(config, 'cortina_admin_dashboard', {
      p_token: token,
      p_days: 14,
      p_timezone: timezone(),
    });
    return jsonResponse({ ...data, base_url: baseUrl(request) });
  }

  if (pathname === '/api/cortina/links') {
    if (method === 'GET') {
      const links = await callRpc(config, 'cortina_admin_list_links', { p_token: token });
      return jsonResponse({ links: links || [], base_url: baseUrl(request) });
    }
    if (method === 'POST') {
      const input = cleanLinkInput(await readJsonBody(request), true);
      const result = await callRpc(config, 'cortina_admin_save_link', {
        p_token: token,
        p_link_id: null,
        p_fields: input.fields,
        p_targets: input.targets,
      });
      return jsonResponse({
        ...result,
        short_url: shortLink(request, result.link.slug),
        base_url: baseUrl(request),
      }, 201);
    }
  }

  const match = pathname.match(
    new RegExp(`^/api/cortina/links/(${UUID_PATTERN})(?:/(stats|toggle|export))?$`, 'i'),
  );
  if (match) {
    const id = match[1].toLowerCase();
    const action = match[2] || '';

    if (!action && method === 'GET') {
      const result = await callRpc(config, 'cortina_admin_get_link', {
        p_token: token,
        p_link_id: id,
      });
      return jsonResponse({
        ...result,
        short_url: shortLink(request, result.link.slug),
        base_url: baseUrl(request),
      });
    }

    if (!action && method === 'PUT') {
      const input = cleanLinkInput(await readJsonBody(request), false);
      const result = await callRpc(config, 'cortina_admin_save_link', {
        p_token: token,
        p_link_id: id,
        p_fields: input.fields,
        p_targets: input.targets,
      });
      return jsonResponse({
        ...result,
        short_url: shortLink(request, result.link.slug),
        base_url: baseUrl(request),
      });
    }

    if (!action && method === 'DELETE') {
      await callRpc(config, 'cortina_admin_delete_link', { p_token: token, p_link_id: id });
      return jsonResponse({ ok: true });
    }

    if (action === 'toggle' && method === 'POST') {
      const result = await callRpc(config, 'cortina_admin_toggle_link', {
        p_token: token,
        p_link_id: id,
      });
      return jsonResponse({
        ...result,
        short_url: shortLink(request, result.link.slug),
        base_url: baseUrl(request),
      });
    }

    if (action === 'stats' && method === 'GET') {
      const rawDays = Number.parseInt(new URL(request.url).searchParams.get('days') || '30', 10);
      const days = Number.isFinite(rawDays) ? Math.min(365, Math.max(1, rawDays)) : 30;
      const data = await callRpc(config, 'cortina_admin_stats', {
        p_token: token,
        p_link_id: id,
        p_days: days,
        p_timezone: timezone(),
      });
      return jsonResponse({ ...data, base_url: baseUrl(request) });
    }

    if (action === 'export' && method === 'GET') {
      const data = await callRpc(config, 'cortina_admin_export', {
        p_token: token,
        p_link_id: id,
      });
      const rows = Array.isArray(data?.clicks) ? data.clicks : [];
      const lines = [
        ['Data', 'IP hash', 'País', 'Dispositivo', 'Navegador', 'Origem', 'Bot', 'User agent']
          .map(csvCell)
          .join(','),
      ];
      for (const row of rows) {
        lines.push([
          csvDate(row.created_at),
          row.ip_hash,
          row.country,
          row.device,
          row.browser,
          row.referrer,
          row.is_bot ? 'sim' : 'não',
          row.user_agent,
        ].map(csvCell).join(','));
      }
      return new Response(`\uFEFF${lines.join('\r\n')}`, {
        status: 200,
        headers: {
          'Content-Type': 'text/csv; charset=utf-8',
          'Content-Disposition': `attachment; filename="cliques-${data?.slug || 'link'}.csv"`,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
        },
      });
    }
  }

  throw new ApiError(404, 'Rota não encontrada.');
}

export async function handleCortinaRequest(request) {
  try {
    const url = new URL(request.url);
    const pathname = url.pathname.replace(/\/+$/, '') || '/';

    const publicMatch =
      pathname.match(/^(?:\/api)?\/g\/([a-z0-9_-]{2,64})$/i) ||
      pathname.match(/^\/([a-z0-9_-]{2,64})$/i);
    if (['GET', 'HEAD'].includes(request.method) && publicMatch) {
      return await handlePublic(request, publicMatch[1]);
    }

    if (pathname === '/api/cortina' || pathname.startsWith('/api/cortina/')) {
      if (['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method)) validateSameOrigin(request);
      const config = getSupabaseConfig();
      if (!config) throw new ApiError(503, 'A conexão com o Supabase ainda precisa ser configurada na Vercel.');
      return await handleAdmin(request, config, pathname);
    }

    return jsonResponse({ error: 'Rota não encontrada.' }, 404);
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse({ error: error.message }, error.status);
    }
    return jsonResponse({ error: 'Não foi possível concluir a solicitação.' }, 500);
  }
}
