import assert from 'node:assert/strict';
import test from 'node:test';
import worker from '../worker.mjs';

function createAssetsStub() {
  const calls = [];
  return {
    calls,
    async fetch(requestOrUrl) {
      const url = typeof requestOrUrl === 'string'
        ? new URL(requestOrUrl)
        : requestOrUrl instanceof URL
          ? requestOrUrl
          : new URL(requestOrUrl.url);
      calls.push(url.pathname);

      if (
        url.pathname === '/index.html' ||
        url.pathname === '/biancay/index.html' ||
        url.pathname === '/biancarossi/index.html' ||
        url.pathname === '/cortina/index.html' ||
        url.pathname === '/cortina/app.js' ||
        url.pathname === '/assets/main.js'
      ) {
        return new Response(`asset:${url.pathname}`, {
          status: 200,
          headers: { 'Content-Type': 'text/html; charset=utf-8' },
        });
      }

      return new Response('Not found', { status: 404 });
    },
  };
}

test('worker routes static sub-sites and SPA paths with expected headers', async () => {
  const assets = createAssetsStub();
  const env = { ASSETS: assets };

  const cortinaRes = await worker.fetch(new Request('https://mepriv.com/cortina'), env);
  assert.equal(cortinaRes.status, 200);
  assert.equal(await cortinaRes.text(), 'asset:/cortina/index.html');
  assert.equal(cortinaRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
  assert.equal(cortinaRes.headers.get('X-Content-Type-Options'), 'nosniff');
  assert.equal(cortinaRes.headers.get('Cache-Control'), 'no-store');
  assert.match(cortinaRes.headers.get('Content-Security-Policy') || '', /default-src 'self'/);

  const biancayRes = await worker.fetch(new Request('https://mepriv.com/biancay'), env);
  assert.equal(biancayRes.status, 200);
  assert.equal(await biancayRes.text(), 'asset:/biancay/index.html');

  const biancarossiRes = await worker.fetch(new Request('https://mepriv.com/biancarossi/'), env);
  assert.equal(biancarossiRes.status, 200);
  assert.equal(await biancarossiRes.text(), 'asset:/biancarossi/index.html');

  const adminRes = await worker.fetch(new Request('https://mepriv.com/admin/users'), env);
  assert.equal(adminRes.status, 200);
  assert.equal(await adminRes.text(), 'asset:/index.html');
});

test('worker returns browser_fallback for /api/admin/session when Supabase is not configured', async () => {
  const assets = createAssetsStub();
  const prevUrl = process.env.SUPABASE_URL;
  const prevKey = process.env.SUPABASE_PUBLISHABLE_KEY;
  const prevAnon = process.env.SUPABASE_ANON_KEY;
  const prevService = process.env.SUPABASE_SERVICE_ROLE_KEY;
  delete process.env.SUPABASE_URL;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  delete process.env.SUPABASE_ANON_KEY;
  delete process.env.SUPABASE_SERVICE_ROLE_KEY;

  try {
    const res = await worker.fetch(new Request('https://mepriv.com/api/admin/session'), {
      ASSETS: assets,
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.mode, 'browser_fallback');
    assert.equal(body.user, null);
  } finally {
    if (prevUrl !== undefined) process.env.SUPABASE_URL = prevUrl;
    if (prevKey !== undefined) process.env.SUPABASE_PUBLISHABLE_KEY = prevKey;
    if (prevAnon !== undefined) process.env.SUPABASE_ANON_KEY = prevAnon;
    if (prevService !== undefined) process.env.SUPABASE_SERVICE_ROLE_KEY = prevService;
  }
});

test('worker routes /g/:slug and /:slug to cortina handler with security headers', async () => {
  const assets = createAssetsStub();
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    if (String(url).includes('/rest/v1/rpc/cortina_resolve')) {
      const payload = JSON.parse(init.body);
      return new Response(
        JSON.stringify({
          id: '22222222-2222-4222-8222-222222222222',
          slug: payload.p_slug,
          title: 'Promo',
          mode: 'redirect',
          url: `https://example.com/${payload.p_slug}`,
          fallback_url: '',
          decoy: false,
          pixels: '',
          og_title: '',
          og_description: '',
          og_image: '',
        }),
        { status: 200, headers: { 'Content-Type': 'application/json' } }
      );
    }
    throw new Error(`Unexpected fetch: ${url}`);
  };

  try {
    const env = {
      ASSETS: assets,
      SUPABASE_URL: 'https://supabase.test',
      SUPABASE_PUBLISHABLE_KEY: 'anon-key',
    };

    const gRes = await worker.fetch(new Request('https://mepriv.com/g/promo-1'), env);
    assert.equal(gRes.status, 302);
    assert.equal(gRes.headers.get('Location'), 'https://example.com/promo-1');
    assert.equal(gRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(gRes.headers.get('Referrer-Policy'), 'no-referrer');

    const rootSlugRes = await worker.fetch(new Request('https://mepriv.com/promo-2'), env);
    assert.equal(rootSlugRes.status, 302);
    assert.equal(rootSlugRes.headers.get('Location'), 'https://example.com/promo-2');
    assert.equal(rootSlugRes.headers.get('X-Robots-Tag'), 'noindex, nofollow');
    assert.equal(rootSlugRes.headers.get('Referrer-Policy'), 'no-referrer');
  } finally {
    globalThis.fetch = originalFetch;
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_PUBLISHABLE_KEY;
  }
});
