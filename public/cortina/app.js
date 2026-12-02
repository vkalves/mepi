(function () {
  'use strict';

  const app = document.getElementById('app');
  const toastEl = document.getElementById('toast');
  const TIME_ZONE = 'America/Sao_Paulo';
  const numberFormat = new Intl.NumberFormat('pt-BR');
  const timeFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
  const dateTimeFormat = new Intl.DateTimeFormat('pt-BR', {
    timeZone: TIME_ZONE,
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });

  const state = {
    user: null,
    baseUrl: window.location.origin,
    overview: null,
  };

  let toastTimer = null;

  function esc(value) {
    return String(value ?? '').replace(/[&<>"']/g, (character) => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    }[character]));
  }

  function toast(message, type = 'ok') {
    toastEl.textContent = message;
    toastEl.className = `toast show ${type}`;
    window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(() => {
      toastEl.className = 'toast';
    }, 2800);
  }

  async function api(path, options = {}) {
    const response = await fetch(`/api/cortina${path}`, {
      credentials: 'same-origin',
      ...options,
      headers: {
        ...(options.body ? { 'Content-Type': 'application/json' } : {}),
        ...(options.headers || {}),
      },
    });

    if (response.status === 401) {
      state.user = null;
      showLogin();
      const error = new Error('Sessão expirada. Entre novamente.');
      error.handled = true;
      throw error;
    }

    const type = response.headers.get('content-type') || '';
    const data = type.includes('application/json')
      ? await response.json().catch(() => ({}))
      : {};

    if (!response.ok) {
      throw new Error(data.error || 'Não foi possível concluir a solicitação.');
    }
    return data;
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      return navigator.clipboard.writeText(text);
    }
    const area = document.createElement('textarea');
    area.value = text;
    area.style.position = 'fixed';
    area.style.opacity = '0';
    document.body.appendChild(area);
    area.select();
    const copied = document.execCommand('copy');
    area.remove();
    if (!copied) throw new Error('copy failed');
  }

  function fmt(value) {
    return numberFormat.format(Number(value) || 0);
  }

  function timeShort(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : timeFormat.format(date);
  }

  function dateTime(value) {
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? '—' : dateTimeFormat.format(date);
  }

  function dateLabel(value) {
    if (!value || typeof value !== 'string') return '';
    const parts = value.split('-');
    return parts.length === 3 ? `${parts[2]}/${parts[1]}` : value;
  }

  function modeLabel(mode) {
    return ({ redirect: 'Redirect 302', pixel: 'Pixel', deeplink: 'Deep link' })[mode] || 'Redirect 302';
  }

  function deviceLabel(value) {
    return ({ mobile: 'Mobile', desktop: 'Desktop', tablet: 'Tablet', bot: 'Bot' })[value] || '—';
  }

  function referrerLabel(value) {
    return value || 'Direto';
  }

  function countryLabel(value) {
    return value || 'Desconhecido';
  }

  function randomSlug() {
    const alphabet = 'abcdefghijkmnopqrstuvwxyz23456789';
    let slug = '';
    for (let index = 0; index < 7; index += 1) {
      slug += alphabet.charAt(Math.floor(Math.random() * alphabet.length));
    }
    return slug;
  }

  function navIcon(name) {
    const icons = {
      dashboard: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/></svg>',
      links: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>',
      account: '<svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/></svg>',
    };
    return icons[name] || '';
  }

  function navLink(href, label, key, active) {
    return `<a href="${href}" class="${active === key ? 'active' : ''}">${navIcon(key)}<span>${esc(label)}</span></a>`;
  }

  function shell(content, title, active) {
    const name = state.user?.username || state.user?.name || state.user?.email || 'Conta';
    return `<div class="shell">
      <aside class="sidebar" id="sidebar">
        <a class="brand" href="#/"><span class="brand-mark">c</span><span>Cortina</span></a>
        <nav class="nav">
          ${navLink('#/', 'Dashboard', 'dashboard', active)}
          ${navLink('#/links', 'Links', 'links', active)}
          ${navLink('#/account', 'Conta', 'account', active)}
        </nav>
        <div class="sidebar-foot">
          <div class="user-chip"><span class="dot"></span><span>${esc(name)}</span></div>
          <button class="linklike" type="button" data-action="logout">Sair</button>
        </div>
      </aside>
      <div class="main">
        <header class="topbar">
          <button class="burger" type="button" data-action="toggle-nav" aria-label="Menu"><span></span><span></span><span></span></button>
          <h1>${esc(title)}</h1>
          <a class="btn ghost small" href="/" target="_blank" rel="noopener">Ver site</a>
        </header>
        <main class="content">${content}</main>
      </div>
    </div>`;
  }

  function loading(label) {
    return `<div class="card"><div class="spinner"></div><p class="muted">${esc(label)}</p></div>`;
  }

  function statCard(label, value, sub) {
    return `<div class="card stat">
      <span class="stat-label">${esc(label)}</span>
      <strong class="stat-value">${fmt(value)}</strong>
      ${sub ? `<span class="stat-sub">${esc(sub)}</span>` : ''}
    </div>`;
  }

  function chart(daily, dense) {
    if (!Array.isArray(daily) || !daily.length) return '<p class="muted">Sem dados.</p>';
    const max = Math.max(1, ...daily.map((point) => Number(point.count) || 0));
    return `<div class="chart ${dense ? 'dense' : ''}">${daily.map((point, index) => {
      const count = Number(point.count) || 0;
      const height = Math.max(2, Math.round((count / max) * 100));
      const label = dateLabel(point.date);
      const show = !dense || index % 5 === 0 || index === daily.length - 1;
      return `<div class="bar-col" title="${esc(label)}: ${fmt(count)}"><div class="bar" style="height:${height}%"></div>${show ? `<span class="bar-label">${esc(label)}</span>` : ''}</div>`;
    }).join('')}</div>`;
  }

  function breakdownCard(title, rows, formatter) {
    const list = Array.isArray(rows) ? rows : [];
    const format = typeof formatter === 'function' ? formatter : (value) => value;
    return `<section class="card">
      <div class="card-head"><h2>${esc(title)}</h2></div>
      ${list.length
        ? `<table class="table compact"><tbody>${list.map((row) => `<tr><td>${esc(format(row.label))}</td><td class="right numeric">${fmt(row.count)}</td></tr>`).join('')}</tbody></table>`
        : '<p class="muted">Sem dados.</p>'}
    </section>`;
  }

  function showLogin(message = '') {
    state.user = null;
    app.innerHTML = `<div class="auth-body">
      <div class="auth-wrap">
        <div class="auth-brand"><span class="brand-mark">c</span><span>Cortina</span></div>
        <div class="auth-card">
          <h2>Entrar no painel</h2>
          <p class="muted">Use sua conta admin do mepriv.com.</p>
          ${message ? `<div class="flash bad">${esc(message)}</div>` : ''}
          <form id="login-form" class="stack">
            <label><span>Usuário ou e-mail</span><input type="text" name="identifier" autocomplete="username" required autofocus></label>
            <label><span>Senha</span><input type="password" name="password" autocomplete="current-password" required></label>
            <button class="btn primary block" type="submit">Entrar</button>
          </form>
          <p class="auth-foot"><a href="/admin">Painel principal</a></p>
        </div>
      </div>
    </div>`;

    const form = document.getElementById('login-form');
    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      button.disabled = true;
      button.textContent = 'Entrando...';
      try {
        const response = await fetch('/api/admin/login', {
          method: 'POST',
          credentials: 'same-origin',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: form.elements.namedItem('identifier').value,
            password: form.elements.namedItem('password').value,
          }),
        });
        const data = await response.json().catch(() => ({}));
        if (!response.ok) throw new Error(data.error || 'Usuário ou senha incorretos.');
        state.user = data.user;
        if (!window.location.hash) window.location.hash = '#/';
        await renderRoute();
      } catch (error) {
        showLogin(error.message);
      }
    });
  }

  async function dashboardView() {
    app.innerHTML = shell(loading('Carregando painel...'), 'Dashboard', 'dashboard');
    const data = await api('/overview');
    state.overview = data;
    state.baseUrl = data.base_url || state.baseUrl;
    const top = Array.isArray(data.top) ? data.top : [];
    const recent = Array.isArray(data.recent) ? data.recent : [];

    app.innerHTML = shell(`
      <div class="stat-grid">
        ${statCard('Cliques hoje', data.clicks_today, 'humanos, sem bots')}
        ${statCard('Últimos 7 dias', data.clicks_week, 'cliques limpos')}
        ${statCard('Links', data.links_active, `${fmt(data.links_total)} no total`)}
        ${statCard('Bots', data.bots_total, 'crawlers / preview')}
      </div>

      <section class="card">
        <div class="card-head"><h2>Cliques por dia</h2><span class="muted small">últimos 14 dias</span></div>
        ${chart(data.daily, false)}
      </section>

      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>Top links</h2><a class="small" href="#/links">ver todos</a></div>
          ${top.length
            ? `<table class="table compact"><thead><tr><th>Link</th><th class="right">Cliques</th></tr></thead><tbody>${top.map((link) => `<tr><td><a href="#/links/${esc(link.id)}">/g/${esc(link.slug)}</a> ${link.status ? '' : '<span class="badge off">pausado</span>'}</td><td class="right numeric">${fmt(link.clicks)}</td></tr>`).join('')}</tbody></table>`
            : '<p class="muted">Nenhum link ainda. <a href="#/links/new">Criar o primeiro</a>.</p>'}
        </section>

        <section class="card">
          <div class="card-head"><h2>Cliques recentes</h2></div>
          ${recent.length
            ? `<table class="table compact"><thead><tr><th>Link</th><th>País</th><th>Quando</th></tr></thead><tbody>${recent.map((click) => `<tr><td>/g/${esc(click.slug)} ${click.is_bot ? '<span class="badge bot">bot</span>' : ''}</td><td>${esc(click.country || '—')}</td><td class="muted small">${esc(timeShort(click.created_at))}</td></tr>`).join('')}</tbody></table>`
            : '<p class="muted">Sem cliques registrados.</p>'}
        </section>
      </div>
    `, 'Dashboard', 'dashboard');
  }

  function emptyLink() {
    return {
      title: '',
      slug: '',
      status: true,
      mode: 'redirect',
      default_url: '',
      fallback_url: '',
      safe_url: '',
      decoy_bots: true,
      pixels: '',
      og_title: '',
      og_description: '',
      og_image: '',
    };
  }

  function emptyTarget() {
    return { url: '', fallback: '', weight: 100, countries: '', devices: '' };
  }

  function deviceOptions(selected) {
    const values = new Set(String(selected || '').split(','));
    return [['', 'Todos'], ['mobile', 'Mobile'], ['desktop', 'Desktop'], ['tablet', 'Tablet']]
      .map(([value, label]) => `<option value="${value}"${values.has(value) ? ' selected' : ''}>${label}</option>`)
      .join('');
  }

  function targetRow(target) {
    return `<div class="repeat-row target-row" data-target>
      <div class="repeat-main">
        <input type="text" data-field="url" value="${esc(target.url)}" placeholder="https://destino-da-rota">
        <input type="text" data-field="fallback" value="${esc(target.fallback)}" placeholder="fallback (opcional)">
      </div>
      <div class="repeat-meta">
        <label class="mini"><span>Peso</span><input type="number" data-field="weight" value="${Number(target.weight) || 100}" min="1" max="1000"></label>
        <label class="mini"><span>Países</span><input type="text" data-field="countries" value="${esc(target.countries)}" placeholder="BR,PT"></label>
        <label class="mini"><span>Dispositivo</span><select data-field="devices">${deviceOptions(target.devices)}</select></label>
        <button class="icon-btn danger" type="button" data-action="remove-target">remover</button>
      </div>
    </div>`;
  }

  function linksTable(links, baseUrl) {
    return `<table class="table">
      <thead><tr><th>Link</th><th>Destino</th><th>Modo</th><th class="right">Rotas</th><th class="right">Cliques</th><th>Status</th><th class="right">Ações</th></tr></thead>
      <tbody id="links-body">${links.map((link) => {
        const shortUrl = `${baseUrl}/g/${link.slug}`;
        const search = `${link.slug} ${link.title || ''} ${link.default_url || ''}`.toLowerCase();
        return `<tr data-search="${esc(search)}">
          <td>
            <div class="slug-cell">
              <a class="slug" href="#/links/${esc(link.id)}">/g/${esc(link.slug)}</a>
              <button class="icon-btn" type="button" data-action="copy" data-copy="${esc(shortUrl)}" title="Copiar">copiar</button>
            </div>
            ${link.title ? `<span class="muted small">${esc(link.title)}</span>` : ''}
          </td>
          <td class="dest">${link.safe_url ? '<span class="badge decoy">decoy</span> ' : ''}${esc(link.default_url)}</td>
          <td><span class="badge mode">${esc(modeLabel(link.mode))}</span></td>
          <td class="right numeric">${fmt(link.targets_count)}</td>
          <td class="right numeric">${fmt(link.clicks)}</td>
          <td>${link.status ? '<span class="badge on">ativo</span>' : '<span class="badge off">pausado</span>'}</td>
          <td class="right actions">
            <a class="icon-btn" href="#/links/${esc(link.id)}/stats">stats</a>
            <a class="icon-btn" href="#/links/${esc(link.id)}">editar</a>
            <button class="icon-btn" type="button" data-action="toggle-link" data-id="${esc(link.id)}">${link.status ? 'pausar' : 'ativar'}</button>
            <button class="icon-btn danger" type="button" data-action="delete-link" data-id="${esc(link.id)}" data-slug="${esc(link.slug)}">remover</button>
          </td>
        </tr>`;
      }).join('')}</tbody>
    </table>`;
  }

  async function linksView() {
    app.innerHTML = shell(loading('Carregando links...'), 'Links', 'links');
    const data = await api('/links');
    state.baseUrl = data.base_url || state.baseUrl;
    const links = Array.isArray(data.links) ? data.links : [];

    app.innerHTML = shell(`
      <div class="page-head">
        <div class="search"><input type="search" id="link-search" placeholder="Buscar slug, título ou destino"></div>
        <a class="btn primary" href="#/links/new">+ Novo link</a>
      </div>
      <div class="card flush">
        ${links.length
          ? linksTable(links, data.base_url || state.baseUrl)
          : '<div class="empty"><p>Nenhum link encontrado.</p><a class="btn primary" href="#/links/new">Criar link</a></div>'}
      </div>
    `, 'Links', 'links');

    const search = document.getElementById('link-search');
    if (search) {
      search.addEventListener('input', () => {
        const term = search.value.trim().toLowerCase();
        document.querySelectorAll('#links-body tr').forEach((row) => {
          row.style.display = !term || (row.dataset.search || '').includes(term) ? '' : 'none';
        });
      });
    }
  }

  function linkFormHtml(link, targets, isEdit) {
    const prefix = `${state.baseUrl}/g/`;
    return `<form id="link-form" class="form">
      <section class="card">
        <div class="card-head"><h2>Identidade</h2></div>
        <div class="form-grid">
          <label>
            <span>Título interno</span>
            <input type="text" name="title" value="${esc(link.title)}" placeholder="Ex: Bianca - bio Instagram">
            <small class="hint">Só para organizar no painel.</small>
          </label>
          <label>
            <span>Slug</span>
            <div class="input-row">
              <span class="prefix">${esc(prefix)}</span>
              <input type="text" name="slug" value="${esc(link.slug)}" placeholder="gerado automaticamente" pattern="[a-z0-9_\\-]{2,64}">
              <button class="btn ghost small" type="button" data-action="gen-slug">Gerar</button>
            </div>
            <small class="hint">Letras minúsculas, números, - e _. Vazio gera sozinho.</small>
          </label>
          <label class="check">
            <input type="checkbox" name="status" value="1"${link.status ? ' checked' : ''}>
            <span>Link ativo</span>
          </label>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Destino</h2></div>
        <div class="form-grid">
          <label>
            <span>Modo de entrega</span>
            <select name="mode">
              <option value="redirect"${link.mode === 'redirect' ? ' selected' : ''}>Redirect 302 (instantâneo)</option>
              <option value="pixel"${link.mode === 'pixel' ? ' selected' : ''}>Pixel / interstitial</option>
              <option value="deeplink"${link.mode === 'deeplink' ? ' selected' : ''}>Deep link (app)</option>
            </select>
            <small class="hint">302 esconde o destino no HTML. Pixel permite rastrear o clique. Deep link tenta abrir o app.</small>
          </label>
          <label>
            <span>Destino principal</span>
            <input type="text" name="default_url" value="${esc(link.default_url)}" placeholder="https://t.me/seu_bot ou tg://resolve?domain=seu_bot" required>
          </label>
          <label>
            <span>Fallback (web)</span>
            <input type="text" name="fallback_url" value="${esc(link.fallback_url)}" placeholder="https://t.me/seu_bot">
            <small class="hint">Usado no deep link quando o app não abre.</small>
          </label>
        </div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Camuflagem</h2><span class="badge mode">bots</span></div>
        <div class="form-grid">
          <label>
            <span>URL de decoy (para bots)</span>
            <input type="text" name="safe_url" value="${esc(link.safe_url)}" placeholder="https://site-inofensivo.com">
            <small class="hint">Crawlers (Meta, Google, Telegram, WhatsApp) recebem esta página no lugar do destino real.</small>
          </label>
          <label class="check">
            <input type="checkbox" name="decoy_bots" value="1"${link.decoy_bots ? ' checked' : ''}>
            <span>Ativar decoy para bots</span>
          </label>
        </div>
      </section>

      <section class="card">
        <div class="card-head">
          <h2>Rotas inteligentes</h2>
          <button class="btn ghost small" type="button" data-action="add-target">+ Adicionar rota</button>
        </div>
        <p class="muted small">Regras por país e dispositivo. O peso controla o teste A/B. Vazio = todos.</p>
        <div class="repeat" id="targets">${targets.map(targetRow).join('')}</div>
      </section>

      <section class="card">
        <div class="card-head"><h2>Pixels e preview</h2></div>
        <div class="form-grid">
          <label class="full">
            <span>Pixels / scripts</span>
            <textarea name="pixels" rows="6" class="mono" placeholder="Cole aqui o pixel da Meta, TikTok, GTM...">${esc(link.pixels)}</textarea>
            <small class="hint">Injetado no modo pixel/deeplink. Aceita HTML e script.</small>
          </label>
          <label>
            <span>OG title</span>
            <input type="text" name="og_title" value="${esc(link.og_title)}" placeholder="Título do card">
          </label>
          <label>
            <span>OG image</span>
            <input type="text" name="og_image" value="${esc(link.og_image)}" placeholder="https://.../foto.jpg">
          </label>
          <label class="full">
            <span>OG description</span>
            <textarea name="og_description" rows="2" placeholder="Descrição do card">${esc(link.og_description)}</textarea>
          </label>
        </div>
      </section>

      <div class="form-actions">
        <button class="btn primary" type="submit">${isEdit ? 'Salvar alterações' : 'Criar link'}</button>
        <a class="btn ghost" href="#/links">Cancelar</a>
        ${isEdit ? `<a class="muted small" href="#/links/${esc(link.id)}/stats">Ver estatísticas</a>` : ''}
      </div>
    </form>`;
  }

  function collectTargets(form) {
    return [...form.querySelectorAll('[data-target]')].map((row) => ({
      url: row.querySelector('[data-field="url"]').value.trim(),
      fallback: row.querySelector('[data-field="fallback"]').value.trim(),
      weight: Number(row.querySelector('[data-field="weight"]').value) || 100,
      countries: row.querySelector('[data-field="countries"]').value.trim(),
      devices: row.querySelector('[data-field="devices"]').value,
    })).filter((target) => target.url);
  }

  async function linkFormView(id) {
    let link = emptyLink();
    let targets = [emptyTarget()];

    if (id) {
      app.innerHTML = shell(loading('Carregando link...'), 'Editar link', 'links');
      const data = await api(`/links/${id}`);
      link = data.link;
      targets = Array.isArray(data.targets) && data.targets.length ? data.targets : [emptyTarget()];
      state.baseUrl = data.base_url || state.baseUrl;
    }

    const isEdit = Boolean(id);
    app.innerHTML = shell(linkFormHtml(link, targets, isEdit), isEdit ? 'Editar link' : 'Novo link', 'links');
    const form = document.getElementById('link-form');

    form.querySelector('[data-action="add-target"]').addEventListener('click', () => {
      document.getElementById('targets').insertAdjacentHTML('beforeend', targetRow(emptyTarget()));
    });

    form.querySelector('[data-action="gen-slug"]').addEventListener('click', () => {
      form.elements.namedItem('slug').value = randomSlug();
    });

    form.addEventListener('submit', async (event) => {
      event.preventDefault();
      const button = form.querySelector('button[type="submit"]');
      const payload = {
        title: form.elements.namedItem('title').value,
        slug: form.elements.namedItem('slug').value.toLowerCase(),
        status: form.elements.namedItem('status').checked,
        mode: form.elements.namedItem('mode').value,
        default_url: form.elements.namedItem('default_url').value,
        fallback_url: form.elements.namedItem('fallback_url').value,
        safe_url: form.elements.namedItem('safe_url').value,
        decoy_bots: form.elements.namedItem('decoy_bots').checked,
        pixels: form.elements.namedItem('pixels').value,
        og_title: form.elements.namedItem('og_title').value,
        og_description: form.elements.namedItem('og_description').value,
        og_image: form.elements.namedItem('og_image').value,
        targets: collectTargets(form),
      };
      button.disabled = true;
      button.textContent = 'Salvando...';
      try {
        if (isEdit) {
          await api(`/links/${id}`, { method: 'PUT', body: JSON.stringify(payload) });
          toast('Link atualizado.');
        } else {
          await api('/links', { method: 'POST', body: JSON.stringify(payload) });
          toast('Link criado.');
        }
        window.location.hash = '#/links';
      } catch (error) {
        toast(error.message, 'bad');
        button.disabled = false;
        button.textContent = isEdit ? 'Salvar alterações' : 'Criar link';
      }
    });
  }

  async function statsView(id) {
    app.innerHTML = shell(loading('Carregando estatísticas...'), 'Estatísticas', 'links');
    const data = await api(`/links/${id}/stats?days=30`);
    state.baseUrl = data.base_url || state.baseUrl;
    const link = data.link;
    const shortUrl = `${data.base_url || state.baseUrl}/g/${link.slug}`;
    const recent = Array.isArray(data.recent) ? data.recent : [];

    app.innerHTML = shell(`
      <div class="page-head">
        <div>
          <a class="muted small" href="#/links">← Links</a>
          <h2 class="page-title">/g/${esc(link.slug)}</h2>
          <div class="muted small">${esc(modeLabel(link.mode))} · ${esc(link.default_url)}</div>
        </div>
        <div class="head-actions">
          <button class="btn ghost small" type="button" data-action="copy" data-copy="${esc(shortUrl)}">copiar link</button>
          <a class="btn ghost small" href="#/links/${esc(link.id)}">editar</a>
          <a class="btn ghost small" href="/api/cortina/links/${esc(link.id)}/export">CSV</a>
        </div>
      </div>

      <div class="stat-grid four">
        ${statCard('Cliques totais', data.total, '')}
        ${statCard('Humanos', data.humans, '')}
        ${statCard('Únicos', data.unique_visitors, 'por IP hash')}
        ${statCard('Bots', data.bots, 'crawlers / preview')}
      </div>

      <section class="card">
        <div class="card-head"><h2>Cliques por dia</h2><span class="muted small">últimos 30 dias</span></div>
        ${chart(data.daily, true)}
      </section>

      <div class="grid-2">
        ${breakdownCard('Países', data.countries, countryLabel)}
        ${breakdownCard('Dispositivos', data.devices, deviceLabel)}
        ${breakdownCard('Navegadores', data.browsers)}
        ${breakdownCard('Origens', data.referrers, referrerLabel)}
      </div>

      <section class="card flush">
        <div class="card-head"><h2>Últimos cliques</h2></div>
        ${recent.length
          ? `<div class="table-scroll"><table class="table"><thead><tr><th>Quando</th><th>País</th><th>Dispositivo</th><th>Navegador</th><th>Origem</th><th>Tipo</th></tr></thead><tbody>${recent.map((click) => `<tr><td class="nowrap">${esc(dateTime(click.created_at))}</td><td>${esc(click.country || '—')}</td><td>${esc(deviceLabel(click.device))}</td><td>${esc(click.browser || '—')}</td><td>${esc(referrerLabel(click.referrer))}</td><td>${click.is_bot ? '<span class="badge bot">bot</span>' : '<span class="badge on">humano</span>'}</td></tr>`).join('')}</tbody></table></div>`
          : '<div class="empty"><p>Nenhum clique ainda.</p></div>'}
      </section>
    `, 'Estatísticas', 'links');
  }

  function accountView() {
    const role = ({ super_admin: 'Administrador principal', member: 'Membro' })[state.user?.role] || state.user?.role || '—';
    app.innerHTML = shell(`
      <div class="grid-2">
        <section class="card">
          <div class="card-head"><h2>Conta</h2></div>
          <div class="kv">
            <span>Usuário</span><strong>${esc(state.user?.username || '—')}</strong>
            <span>Função</span><strong>${esc(role)}</strong>
            <span>Base URL</span><strong>${esc(state.baseUrl || window.location.origin)}</strong>
          </div>
        </section>
        <section class="card">
          <div class="card-head"><h2>Sessão</h2></div>
          <p class="muted small">A sessão é a mesma do painel admin do mepriv.com. Sair encerra o acesso neste navegador.</p>
          <button class="btn" type="button" data-action="logout">Sair da conta</button>
        </section>
      </div>
    `, 'Conta', 'account');
  }

  function notFoundView() {
    app.innerHTML = shell('<div class="card"><p>Página não encontrada.</p><a class="btn ghost" href="#/">Voltar ao painel</a></div>', 'Não encontrado', '');
  }

  async function renderRoute() {
    if (!state.user) return showLogin();
    const hash = (window.location.hash || '#/').replace(/^#/, '');
    const parts = hash.split('/').filter(Boolean);
    document.body.classList.remove('nav-open');

    try {
      if (!parts.length) return await dashboardView();
      if (parts[0] === 'links' && parts.length === 1) return await linksView();
      if (parts[0] === 'links' && parts[1] === 'new') return await linkFormView(null);
      if (parts[0] === 'links' && parts.length === 2) return await linkFormView(parts[1]);
      if (parts[0] === 'links' && parts.length === 3 && parts[2] === 'stats') return await statsView(parts[1]);
      if (parts[0] === 'account') return accountView();
      notFoundView();
    } catch (error) {
      if (error.handled) return;
      app.innerHTML = shell(`<div class="flash bad">${esc(error.message)}</div><a class="btn ghost" href="#/">Voltar</a>`, 'Erro', '');
    }
  }

  document.addEventListener('click', async (event) => {
    const target = event.target.closest('[data-action]');
    if (!target) {
      if (event.target.closest('.nav a')) document.body.classList.remove('nav-open');
      return;
    }
    const action = target.dataset.action;

    if (action === 'toggle-nav') {
      document.body.classList.toggle('nav-open');
      return;
    }

    if (action === 'remove-target') {
      target.closest('[data-target]')?.remove();
      return;
    }

    if (action === 'copy') {
      event.preventDefault();
      try {
        await copyText(target.dataset.copy || '');
        toast('Link copiado.');
      } catch {
        toast('Não foi possível copiar.', 'bad');
      }
      return;
    }

    if (action === 'logout') {
      event.preventDefault();
      await fetch('/api/admin/logout', { method: 'POST', credentials: 'same-origin' }).catch(() => {});
      state.user = null;
      showLogin();
      return;
    }

    if (action === 'delete-link') {
      const slug = target.dataset.slug || '';
      if (!window.confirm(`Remover /g/${slug} e todos os cliques?`)) return;
      try {
        await api(`/links/${target.dataset.id}`, { method: 'DELETE' });
        toast('Link removido.');
        await linksView();
      } catch (error) {
        toast(error.message, 'bad');
      }
      return;
    }

    if (action === 'toggle-link') {
      try {
        const data = await api(`/links/${target.dataset.id}/toggle`, { method: 'POST' });
        toast(data.link.status ? 'Link ativado.' : 'Link pausado.');
        await linksView();
      } catch (error) {
        toast(error.message, 'bad');
      }
    }
  });

  window.addEventListener('hashchange', renderRoute);

  (async function boot() {
    try {
      const response = await fetch('/api/cortina/session', { credentials: 'same-origin' });
      const data = await response.json().catch(() => ({}));
      state.user = data.user || null;
      state.baseUrl = data.baseUrl || window.location.origin;
    } catch {
      state.user = null;
    }
    if (!state.user) return showLogin();
    await renderRoute();
  })();
})();
