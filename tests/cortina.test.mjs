import test from 'node:test';
import assert from 'node:assert/strict';
import { handleCortinaRequest } from '../lib/cortina-api.mjs';

const originalEnv = { ...process.env };
const USER_ID = '11111111-1111-4111-8111-111111111111';
const LINK_ID = '22222222-2222-4222-8222-222222222222';
const COOKIE = 'mepriv_admin_session=test-token';
const USER = {
  id: USER_ID,
  username: 'owner@example.com',
  role: 'super_admin',
  status: 'approved',
};

function setEnv() {
  process.env.SUPABASE_URL = 'https://database.test';
  process.env.SUPABASE_PUBLISHABLE_KEY = 'publishable-test';
  process.env.PUBLIC_BASE_URL = 'https://mepriv.test';
  process.env.CORTINA_IP_SALT = 'test-salt';
  delete process.env.CORTINA_TIMEZONE;
}

function restoreEnv() {
  for (const key of [
    'SUPABASE_URL', 'SUPABASE_PUBLISHABLE_KEY', 'PUBLIC_BASE_URL',
    'CORTINA_IP_SALT', 'CORTINA_TIMEZONE',
  ]) {
    if (originalEnv[key] === undefined) delete process.env[key];
    else process.env[key] = originalEnv[key];
  }
}

function mockFetch(handler) {
  const original = globalThis.fetch;
  globalThis.fetch = async (input, init = {}) => handler(String(input), init);
  return () => { globalThis.fetch = original; };
}

function link(overrides = {}) {
  return {
    id: LINK_ID,
    admin_user_id: USER_ID,
    slug: 'promo',
    title: 'Promo',
    status: true,
    mode: 'redirect',
    default_url: 'https://t.me/example',
    fallback_url: '',
    safe_url: 'https://example.com/safe',
    decoy_bots: true,
    pixels: '',
    og_title: '',
    og_description: '',
    og_image: '',
    clicks: 1,
    bot_clicks: 0,
    last_click_at: '2026-12-01T12:00:00.000Z',
    created_at: '2026-12-01T12:00:00.000Z',
    updated_at: '2026-12-01T12:00:00.000Z',
    targets_count: 1,
    ...overrides,
  };
}

test('public redirect chooses the visitor destination and hashes the IP', async (t) => {
  setEnv();
  t.after(restoreEnv);
  const calls = [];
  const restore = mockFetch(async (url, init) => {
    calls.push({ url, body: JSON.parse(init.body) });
    return Response.json({
      id: LINK_ID, slug: 'promo', title: 'Promo', mode: 'redirect',
      url: 'https://t.me/example', fallback_url: '', decoy: false,
      pixels: '', og_title: '', og_description: '', og_image: '',
    });
  });
  t.after(restore);

  const response = await handleCortinaRequest(new Request('https://mepriv.test/g/promo', {
    headers: {
      'user-agent': 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1',
      'x-vercel-ip-country': 'BR',
      'x-forwarded-for': '203.0.113.10',
    },
  }));

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://t.me/example');
  assert.equal(response.headers.get('cache-control'), 'no-store');
  assert.match(calls[0].url, /\/rest\/v1\/rpc\/cortina_resolve$/);
  assert.equal(calls[0].body.p_slug, 'promo');
  assert.equal(calls[0].body.p_country, 'BR');
  assert.equal(calls[0].body.p_device, 'mobile');
  assert.equal(calls[0].body.p_is_bot, false);
  assert.equal(calls[0].body.p_ip_hash.length, 32);
  assert.ok(!JSON.stringify(calls[0].body).includes('203.0.113.10'));
});

test('root path resolves short links too', async (t) => {
  setEnv();
  t.after(restoreEnv);
  const restore = mockFetch(async () => Response.json({
    id: LINK_ID, slug: 'promo', title: 'Promo', mode: 'redirect',
    url: 'https://t.me/example', fallback_url: '', decoy: false,
    pixels: '', og_title: '', og_description: '', og_image: '',
  }));
  t.after(restore);

  const response = await handleCortinaRequest(new Request('https://mepriv.test/promo', {
    headers: {
      'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
    },
  }));

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://t.me/example');
});

test('crawlers receive the decoy and HEAD has no body', async (t) => {
  setEnv();
  t.after(restoreEnv);
  const restore = mockFetch(async () => Response.json({
    id: LINK_ID, slug: 'promo', title: 'Promo', mode: 'redirect',
    url: 'https://example.com/safe', fallback_url: '', decoy: true,
    pixels: '', og_title: '', og_description: '', og_image: '',
  }));
  t.after(restore);

  const response = await handleCortinaRequest(new Request('https://mepriv.test/g/promo', {
    method: 'HEAD',
    headers: { 'user-agent': 'Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)' },
  }));

  assert.equal(response.status, 302);
  assert.equal(response.headers.get('location'), 'https://example.com/safe');
  assert.equal(await response.text(), '');
});

test('pixel and deep-link modes return HTML', async (t) => {
  setEnv();
  t.after(restoreEnv);
  let mode = 'pixel';
  const restore = mockFetch(async () => Response.json(mode === 'pixel' ? {
    id: LINK_ID, slug: 'promo', title: 'Promo', mode: 'pixel',
    url: 'https://example.org/landing', fallback_url: '',
    pixels: '<script>window.__pix=1;</script>',
    og_title: 'Teste Pixel', og_description: 'Descrição', og_image: '',
  } : {
    id: LINK_ID, slug: 'deep', title: 'Deep', mode: 'deeplink',
    url: 'https://t.me/example', fallback_url: 'https://t.me/example',
    pixels: '', og_title: '', og_description: '', og_image: '',
  }));
  t.after(restore);

  const pixel = await handleCortinaRequest(new Request('https://mepriv.test/g/promo'));
  assert.equal(pixel.status, 200);
  assert.match(pixel.headers.get('content-type'), /text\/html/);
  const pixelHtml = await pixel.text();
  assert.match(pixelHtml, /window\.__pix=1/);
  assert.match(pixelHtml, /http-equiv="refresh"/);

  mode = 'deeplink';
  const deep = await handleCortinaRequest(new Request('https://mepriv.test/g/deep'));
  assert.equal(deep.status, 200);
  const deepHtml = await deep.text();
  assert.match(deepHtml, /tg:\/\/resolve\?domain=example/);
  assert.match(deepHtml, /continuar no navegador/);
});

test('unknown and invalid links return the 404 page', async (t) => {
  setEnv();
  t.after(restoreEnv);
  let payload = null;
  const restore = mockFetch(async () => Response.json(payload));
  t.after(restore);

  const missing = await handleCortinaRequest(new Request('https://mepriv.test/g/nope'));
  assert.equal(missing.status, 404);
  assert.match(await missing.text(), /Link não encontrado/);

  payload = { mode: 'redirect', url: 'javascript:alert(1)' };
  const invalid = await handleCortinaRequest(new Request('https://mepriv.test/g/nope'));
  assert.equal(invalid.status, 404);
});

test('admin routes require the existing admin session', async (t) => {
  setEnv();
  t.after(restoreEnv);
  const restore = mockFetch(async () => Response.json({ user: USER }));
  t.after(restore);

  const unauthorized = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/overview'));
  assert.equal(unauthorized.status, 401);
});

test('session, overview and link list use the admin token', async (t) => {
  setEnv();
  t.after(restoreEnv);
  const seen = [];
  const restore = mockFetch(async (url) => {
    seen.push(url);
    if (url.endsWith('/rpc/admin_get_session')) return Response.json({ user: USER });
    if (url.endsWith('/rpc/cortina_admin_dashboard')) {
      return Response.json({
        links_total: 1, links_active: 1, clicks_total: 10, bots_total: 3,
        clicks_today: 4, clicks_week: 7, daily: [], top: [], recent: [],
      });
    }
    if (url.endsWith('/rpc/cortina_admin_list_links')) return Response.json([link()]);
    throw new Error(`Unexpected request ${url}`);
  });
  t.after(restore);

  const session = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/session', {
    headers: { cookie: COOKIE },
  }));
  assert.equal(session.status, 200);
  const sessionData = await session.json();
  assert.equal(sessionData.user.username, 'owner@example.com');
  assert.equal(sessionData.baseUrl, 'https://mepriv.test');

  const overview = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/overview', {
    headers: { cookie: COOKIE },
  }));
  assert.equal(overview.status, 200);
  const overviewData = await overview.json();
  assert.equal(overviewData.links_total, 1);
  assert.equal(overviewData.base_url, 'https://mepriv.test');

  const links = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/links', {
    headers: { cookie: COOKIE },
  }));
  assert.equal(links.status, 200);
  const linksData = await links.json();
  assert.equal(linksData.links.length, 1);
  assert.equal(linksData.links[0].targets_count, 1);
  assert.ok(seen.some((url) => url.endsWith('/rpc/admin_get_session')));
});

test('link creation validates and sends fields plus targets', async (t) => {
  setEnv();
  t.after(restoreEnv);
  let rpcBody = null;
  const restore = mockFetch(async (url, init) => {
    if (url.endsWith('/rpc/cortina_admin_save_link')) {
      rpcBody = JSON.parse(init.body);
      return Response.json({
        link: link({ slug: rpcBody.p_fields.slug }),
        targets: [{ id: '33333333-3333-4333-8333-333333333333', ...rpcBody.p_targets[0] }],
      });
    }
    throw new Error(`Unexpected request ${url}`);
  });
  t.after(restore);

  const response = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/links', {
    method: 'POST',
    headers: {
      cookie: COOKIE,
      origin: 'https://mepriv.test',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      title: 'Promo',
      slug: 'promo',
      mode: 'redirect',
      default_url: 'https://t.me/example',
      safe_url: 'https://example.com/safe',
      decoy_bots: true,
      targets: [{ url: 'https://t.me/br', weight: 80, countries: 'BR', devices: 'mobile' }],
    }),
  }));

  assert.equal(response.status, 201);
  const data = await response.json();
  assert.equal(data.short_url, 'https://mepriv.test/promo');
  assert.equal(rpcBody.p_token, 'test-token');
  assert.equal(rpcBody.p_link_id, null);
  assert.equal(rpcBody.p_fields.slug, 'promo');
  assert.equal(rpcBody.p_fields.default_url, 'https://t.me/example');
  assert.equal(rpcBody.p_fields.decoy_bots, true);
  assert.equal(rpcBody.p_targets[0].countries, 'BR');
  assert.equal(rpcBody.p_targets[0].devices, 'mobile');
  assert.equal(rpcBody.p_targets[0].weight, 80);
});

test('invalid targets are rejected before writing', async (t) => {
  setEnv();
  t.after(restoreEnv);
  let writes = 0;
  const restore = mockFetch(async () => {
    writes += 1;
    return new Response(null, { status: 500 });
  });
  t.after(restore);

  const response = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/links', {
    method: 'POST',
    headers: {
      cookie: COOKIE,
      origin: 'https://mepriv.test',
      'content-type': 'application/json',
    },
    body: JSON.stringify({
      default_url: 'https://t.me/example',
      targets: [{ url: 'not a url' }],
    }),
  }));

  assert.equal(response.status, 400);
  assert.equal(writes, 0);
});

test('stats and CSV export return owner data', async (t) => {
  setEnv();
  t.after(restoreEnv);
  const restore = mockFetch(async (url) => {
    if (url.endsWith('/rpc/cortina_admin_stats')) {
      return Response.json({
        link: { id: LINK_ID, slug: 'promo', title: 'Promo', mode: 'redirect', default_url: 'https://t.me/example', status: true },
        total: 10, humans: 8, bots: 2, unique_visitors: 5,
        daily: [], countries: [], devices: [], browsers: [], referrers: [], recent: [],
      });
    }
    if (url.endsWith('/rpc/cortina_admin_export')) {
      return Response.json({
        slug: 'promo',
        clicks: [{
          created_at: '2026-12-01T12:00:00.000Z',
          ip_hash: 'abc',
          country: 'BR',
          device: 'mobile',
          os: 'iOS',
          browser: 'Safari',
          referrer: 'instagram.com',
          is_bot: false,
          user_agent: 'UA',
        }],
      });
    }
    throw new Error(`Unexpected request ${url}`);
  });
  t.after(restore);

  const stats = await handleCortinaRequest(new Request(`https://mepriv.test/api/cortina/links/${LINK_ID}/stats?days=30`, {
    headers: { cookie: COOKIE },
  }));
  assert.equal(stats.status, 200);
  const statsData = await stats.json();
  assert.equal(statsData.humans, 8);
  assert.equal(statsData.base_url, 'https://mepriv.test');

  const csv = await handleCortinaRequest(new Request(`https://mepriv.test/api/cortina/links/${LINK_ID}/export`, {
    headers: { cookie: COOKIE },
  }));
  assert.equal(csv.status, 200);
  assert.match(csv.headers.get('content-type'), /text\/csv/);
  assert.match(csv.headers.get('content-disposition'), /cliques-promo\.csv/);
  const body = await csv.text();
  assert.match(body, /"Data","IP hash","País","Dispositivo","Navegador","Origem","Bot","User agent"/);
  assert.match(body, /instagram\.com/);
});

test('unknown admin routes and unauthorized RPCs return the right status', async (t) => {
  setEnv();
  t.after(restoreEnv);
  let rpc = 'none';
  const restore = mockFetch(async () => {
    if (rpc === 'unauthorized') return Response.json({ message: 'unauthorized' }, { status: 401 });
    return Response.json({ user: USER });
  });
  t.after(restore);

  rpc = 'unauthorized';
  const unauthorized = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/overview', {
    headers: { cookie: COOKIE },
  }));
  assert.equal(unauthorized.status, 401);

  const missing = await handleCortinaRequest(new Request('https://mepriv.test/api/cortina/nope', {
    headers: { cookie: COOKIE },
  }));
  assert.equal(missing.status, 404);
});
