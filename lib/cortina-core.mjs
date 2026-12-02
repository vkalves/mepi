import { createHash, randomInt } from 'node:crypto';
import { isIP } from 'node:net';

const BOT_UA = /bot\b|crawler|crawl|spider|slurp|facebookexternalhit|facebookcatalog|telegrambot|twitterbot|discordbot|linkedinbot|embedly|pinterestbot|slackbot|vk_share|w3c_validator|redditbot|applebot|googlebot|bingbot|adidxbot|duckduckbot|baiduspider|yandexbot|exabot|ia_archiver|semrushbot|ahrefsbot|mj12bot|dotbot|petalbot|headlesschrome|phantomjs|puppeteer|playwright|lighthouse|pagespeed|gtmetrix|whatsapp\/|curl\/|wget\/|python-requests|python-urllib|go-http-client|java\/|okhttp|axios\/|node-fetch|libwww|httpclient|scrapy|meta-externalagent|meta-externalfetcher|iframely|gptbot|chatgpt-user|claude-web|perplexitybot|bytespider|amazonbot/i;
const SLUG_ALPHABET = 'abcdefghijkmnopqrstuvwxyz23456789';
const TELEGRAM_HOST = /^https?:\/\/(?:www\.)?t(?:elegram)?\.me\/(?:s\/)?([A-Za-z0-9_]+)(?:\?.*)?$/i;

export function cleanText(value, limit, fallback = '') {
  if (typeof value !== 'string') return fallback;
  return value.trim().slice(0, limit);
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[character]));
}

export function toBoolean(value, fallback = false) {
  if (value === true || value === 'true' || value === 1 || value === '1') return true;
  if (value === false || value === 'false' || value === 0 || value === '0') return false;
  return fallback;
}

export function parseUserAgent(userAgent = '') {
  const ua = String(userAgent || '');
  const bot = BOT_UA.test(ua);

  let device = 'desktop';
  if (/ipad|tablet|playbook|silk|(android(?!.*mobile))/i.test(ua)) device = 'tablet';
  else if (/mobile|iphone|ipod|android.*mobile|windows phone|blackberry|opera mini|iemobile/i.test(ua)) device = 'mobile';

  let os = 'Other';
  if (/iphone|ipad|ipod/i.test(ua)) os = 'iOS';
  else if (/android/i.test(ua)) os = 'Android';
  else if (/windows nt/i.test(ua)) os = 'Windows';
  else if (/mac os x|macintosh/i.test(ua)) os = 'macOS';
  else if (/linux/i.test(ua)) os = 'Linux';

  let browser = 'Other';
  if (/edg\//i.test(ua)) browser = 'Edge';
  else if (/opr\/|opera/i.test(ua)) browser = 'Opera';
  else if (/samsungbrowser/i.test(ua)) browser = 'Samsung';
  else if (/instagram/i.test(ua)) browser = 'Instagram';
  else if (/tiktok|musical_ly|bytedancewebview/i.test(ua)) browser = 'TikTok';
  else if (/fban|fbav/i.test(ua)) browser = 'Facebook';
  else if (/firefox\/|fxios/i.test(ua)) browser = 'Firefox';
  else if (/chrome\/|crios/i.test(ua)) browser = 'Chrome';
  else if (/safari/i.test(ua)) browser = 'Safari';

  if (bot) device = 'bot';

  return { bot, device, os, browser };
}

export function clientIp(request) {
  const forwarded = String(request.headers.get('x-forwarded-for') || '');
  const candidates = [
    request.headers.get('cf-connecting-ip'),
    ...forwarded.split(','),
    request.headers.get('x-real-ip'),
  ];
  for (const candidate of candidates) {
    const ip = String(candidate || '').trim();
    if (ip && isIP(ip)) return ip;
  }
  return '0.0.0.0';
}

export function hashIp(ip) {
  const salt = process.env.CORTINA_IP_SALT || process.env.SUPABASE_URL || 'cortina';
  return createHash('sha256').update(`${salt}|${ip}`).digest('hex').slice(0, 32);
}

export function countryCode(request) {
  for (const name of ['x-vercel-ip-country', 'cf-ipcountry', 'x-country-code', 'x-geo-country']) {
    const value = String(request.headers.get(name) || '').trim().toUpperCase();
    if (/^[A-Z]{2}$/.test(value) && value !== 'XX') return value;
  }
  return '';
}

export function referrerHost(request) {
  const raw = String(request.headers.get('referer') || '');
  if (!raw) return '';
  try {
    const url = new URL(raw);
    if (url.protocol === 'http:' || url.protocol === 'https:') return url.hostname.slice(0, 100);
  } catch {}
  return '';
}

export function normalizeDestination(value) {
  const raw = cleanText(value, 2048);
  if (!raw) return '';
  if (/^tg:\/\/[A-Za-z0-9_?=&%./+\-]+$/.test(raw)) return raw;
  const withProtocol = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withProtocol);
    if (url.protocol === 'https:' || url.protocol === 'http:') return url.href;
  } catch {}
  return '';
}

export function normalizeHttpUrl(value) {
  const destination = normalizeDestination(value);
  return /^https?:\/\//i.test(destination) ? destination : '';
}

export function normalizeCountries(value) {
  const codes = String(value || '')
    .toUpperCase()
    .split(/[\s,;]+/)
    .filter((code) => /^[A-Z]{2}$/.test(code) && code !== 'XX');
  return [...new Set(codes)].join(',');
}

export function normalizeDevices(value) {
  const allowed = new Set(['mobile', 'desktop', 'tablet']);
  const devices = String(value || '')
    .toLowerCase()
    .split(/[\s,;]+/)
    .filter((device) => allowed.has(device));
  return [...new Set(devices)].join(',');
}

export function isValidSlug(slug) {
  return /^[a-z0-9_-]{2,64}$/.test(String(slug || ''));
}

export function generateSlug(length = 7) {
  let slug = '';
  for (let index = 0; index < length; index += 1) {
    slug += SLUG_ALPHABET[randomInt(0, SLUG_ALPHABET.length)];
  }
  return slug;
}

export function telegramAppUrl(url) {
  if (String(url).startsWith('tg://')) return String(url);
  const match = String(url).match(TELEGRAM_HOST);
  return match ? `tg://resolve?domain=${match[1]}` : '';
}

export function telegramWebUrl(url) {
  const match = String(url).match(/^tg:\/\/resolve\?domain=([A-Za-z0-9_]+)/i);
  return match ? `https://t.me/${match[1]}` : String(url);
}
