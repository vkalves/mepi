import { escapeHtml, telegramAppUrl, telegramWebUrl } from './cortina-core.mjs';

function jsValue(value) {
  return JSON.stringify(value ?? '')
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026');
}

function pageTitle(link) {
  return link.og_title || link.title || 'Redirecionando';
}

function ogTags(link) {
  const title = pageTitle(link);
  const description = link.og_description || '';
  const image = link.og_image || '';
  return [
    `<meta property="og:title" content="${escapeHtml(title)}">`,
    description ? `<meta property="og:description" content="${escapeHtml(description)}">` : '',
    image ? `<meta property="og:image" content="${escapeHtml(image)}">` : '',
  ].filter(Boolean).join('\n    ');
}

export function renderPixelPage(link, url) {
  const title = pageTitle(link);
  return `<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <title>${escapeHtml(title)}</title>
    ${ogTags(link)}
    <meta http-equiv="refresh" content="1;url=${escapeHtml(url)}">
    ${link.pixels || ''}
    <style>
        :root { color-scheme: dark; }
        * { box-sizing: border-box; }
        body {
            margin: 0; min-height: 100vh; display: grid; place-items: center;
            background: #08080c; color: #ececf3;
            font: 15px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
        }
        .box { text-align: center; padding: 32px; }
        .spinner {
            width: 38px; height: 38px; margin: 0 auto 22px; border-radius: 50%;
            border: 3px solid rgba(255,255,255,.12); border-top-color: #8b5cf6;
            animation: spin .8s linear infinite;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
        h1 { font-size: 18px; margin: 0 0 8px; font-weight: 600; }
        p { color: #8e8ea3; margin: 0 0 22px; font-size: 13px; }
        a.btn {
            display: inline-block; padding: 11px 20px; border-radius: 9px;
            background: #8b5cf6; color: #fff; text-decoration: none; font-weight: 600; font-size: 14px;
        }
        .small { margin-top: 18px; font-size: 12px; color: #5d5d72; }
        .small a { color: #8e8ea3; }
    </style>
</head>
<body>
    <div class="box">
        <div class="spinner"></div>
        <h1>${escapeHtml(title)}</h1>
        <p>Aguarde, abrindo o destino...</p>
        <a class="btn" href="${escapeHtml(url)}" rel="noopener">Continuar</a>
        <div class="small">Se nada acontecer, <a href="${escapeHtml(url)}" rel="noopener">clique aqui</a>.</div>
    </div>
    <script>
    (function () {
        var target = ${jsValue(url)};
        setTimeout(function () { window.location.replace(target); }, 300);
    })();
    </script>
</body>
</html>`;
}

export function renderDeeplinkPage(link, url, fallback = '') {
  const title = pageTitle(link);
  const appUrl = telegramAppUrl(url);
  const webUrl = fallback || telegramWebUrl(url) || (String(url).startsWith('http') ? url : 'https://t.me/');
  const buttonUrl = appUrl || webUrl;
  return `<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <meta name="referrer" content="no-referrer">
    <title>${escapeHtml(title)}</title>
    ${ogTags(link)}
    ${link.pixels || ''}
    <style>
        :root { color-scheme: dark; }
        * { box-sizing: border-box; }
        body {
            margin: 0; min-height: 100dvh; display: grid; place-items: center;
            background: radial-gradient(900px 420px at 50% -10%, #1a1130 0%, #08080c 60%);
            color: #ececf3;
            font: 15px/1.55 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
        }
        .box { text-align: center; padding: 32px; max-width: 380px; }
        .icon {
            width: 72px; height: 72px; margin: 0 auto 20px; border-radius: 22px;
            display: grid; place-items: center;
            background: linear-gradient(135deg, #8b5cf6, #6d28d9);
            box-shadow: 0 16px 40px rgba(109, 40, 217, .38);
        }
        .icon svg { width: 38px; height: 38px; }
        h1 { font-size: 19px; margin: 0 0 8px; font-weight: 650; }
        p { color: #9696ab; margin: 0 0 24px; font-size: 13.5px; }
        a.btn {
            display: inline-block; padding: 13px 24px; border-radius: 11px;
            background: linear-gradient(135deg, #8b5cf6, #6d28d9); color: #fff;
            text-decoration: none; font-weight: 600; font-size: 15px;
        }
        .fallback { margin-top: 20px; font-size: 12px; color: #5d5d72; }
        .fallback a { color: #9d9db3; }
        .spinner {
            width: 16px; height: 16px; border-radius: 50%;
            border: 2px solid rgba(255,255,255,.2); border-top-color: #fff;
            animation: spin .8s linear infinite; display: inline-block; vertical-align: -3px; margin-right: 8px;
        }
        @keyframes spin { to { transform: rotate(360deg); } }
    </style>
</head>
<body>
    <div class="box">
        <div class="icon">
            <svg viewBox="0 0 24 24" fill="none" stroke="#fff" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">
                <path d="M21.5 4.5 2.8 11.7c-.9.3-.9 1.6.1 1.9l4.7 1.4 1.8 5.4c.3.9 1.5 1 2 .2l2.5-3.3 4.6 3.4c.8.6 1.9.2 2.1-.8l2.3-14.1c.1-.8-.7-1.5-1.4-1.3Z"/>
                <path d="m7.6 15 11.2-8.1-8.4 9.2"/>
            </svg>
        </div>
        <h1>${escapeHtml(title)}</h1>
        <p><span class="spinner"></span>Se o app não abrir, use o botão.</p>
        <a class="btn" id="open-app" href="${escapeHtml(buttonUrl)}" rel="noopener">Abrir agora</a>
        <div class="fallback">ou <a href="${escapeHtml(webUrl)}" rel="noopener">continuar no navegador</a></div>
    </div>
    <script>
    (function () {
        var appUrl = ${jsValue(appUrl)};
        var webUrl = ${jsValue(webUrl)};
        var left = false;

        document.addEventListener('visibilitychange', function () {
            if (document.hidden) { left = true; }
        });
        window.addEventListener('blur', function () { left = true; });

        if (appUrl) {
            setTimeout(function () {
                try { window.location.href = appUrl; } catch (e) {}
            }, 220);
        }

        setTimeout(function () {
            if (!left && webUrl) { window.location.replace(webUrl); }
        }, 1600);

        var button = document.getElementById('open-app');
        if (button && appUrl) {
            button.addEventListener('click', function (event) {
                event.preventDefault();
                window.location.href = appUrl;
            });
        }
    })();
    </script>
</body>
</html>`;
}

export function renderNotFoundPage() {
  return `<!doctype html>
<html lang="pt-BR">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="robots" content="noindex, nofollow">
    <title>Link não encontrado</title>
    <style>
        :root { color-scheme: dark; }
        * { box-sizing: border-box; }
        body {
            margin: 0; min-height: 100vh; display: grid; place-items: center;
            background: radial-gradient(900px 500px at 50% -10%, #15121f 0%, #08080c 60%);
            color: #ececf3;
            font: 15px/1.6 ui-sans-serif, system-ui, -apple-system, "Segoe UI", Roboto, Arial, sans-serif;
        }
        .wrap { text-align: center; padding: 32px; }
        .code { font-size: 72px; font-weight: 800; letter-spacing: -3px; color: #2b2b3a; line-height: 1; }
        h1 { font-size: 19px; margin: 10px 0 8px; }
        p { color: #8e8ea3; margin: 0; font-size: 13.5px; }
    </style>
</head>
<body>
    <div class="wrap">
        <div class="code">404</div>
        <h1>Link não encontrado</h1>
        <p>O endereço não existe ou foi desativado.</p>
    </div>
</body>
</html>`;
}
