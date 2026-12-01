import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";

const COOKIE_NAME = "mepriv_admin_session";
const COOKIE_MAX_AGE = 60 * 60 * 24 * 30; // 30 days
const MAX_BODY_BYTES = 16 * 1024;
const PRINCIPAL_ADMIN_LOGIN = "valdickalves19@gmail.com";
const PRINCIPAL_ADMIN_SEED_HASH =
  "pbkdf2$120000$9f4b2e81c7d340a6e51928374650bcda$0f705f924231c8287baf301cd3950a91e7a6647bf4ec1e3f41f72b77848dd08a";

const LOCAL_STORE_DIR = path.resolve(process.cwd(), "data.local");
const LOCAL_STORE_FILE = path.join(LOCAL_STORE_DIR, "admin-store.json");

class ApiError extends Error {
  constructor(status, message, code = "ERROR", extra = {}) {
    super(message);
    this.status = status;
    this.code = code;
    this.extra = extra;
  }
}

function getSupabaseConfig() {
  const url = (process.env.SUPABASE_URL || "").trim().replace(/\/+$/, "");
  const key = (
    process.env.SUPABASE_PUBLISHABLE_KEY ||
    process.env.SUPABASE_ANON_KEY ||
    process.env.SUPABASE_SERVICE_ROLE_KEY ||
    ""
  ).trim();
  if (!url || !key) return null;
  return { url, key };
}

function isSecureRequest(request) {
  try {
    const url = new URL(request.url);
    if (url.protocol === "https:") return true;
  } catch {}
  const proto = (request.headers.get("x-forwarded-proto") || "").split(",")[0].trim();
  return proto === "https" || process.env.NODE_ENV === "production";
}

function buildSessionCookie(request, token) {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  return `${COOKIE_NAME}=${encodeURIComponent(token)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${COOKIE_MAX_AGE}${secure}`;
}

function buildClearedCookie(request) {
  const secure = isSecureRequest(request) ? "; Secure" : "";
  return `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0${secure}`;
}

function readSessionToken(request) {
  const header = request.headers.get("cookie") || "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx < 0) continue;
    const name = part.slice(0, idx).trim();
    if (name !== COOKIE_NAME) continue;
    try {
      return decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      return "";
    }
  }
  return "";
}

function jsonResponse(payload, status = 200, cookies = []) {
  const headers = new Headers({
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
  });
  for (const cookie of cookies) {
    headers.append("Set-Cookie", cookie);
  }
  return new Response(JSON.stringify(payload), { status, headers });
}

function validateSameOrigin(request) {
  const origin = request.headers.get("origin");
  if (!origin) return;
  try {
    const reqUrl = new URL(request.url);
    const originUrl = new URL(origin);
    const forwardedHost = (request.headers.get("x-forwarded-host") || reqUrl.host)
      .split(",")[0]
      .trim();
    if (originUrl.host !== reqUrl.host && originUrl.host !== forwardedHost) {
      throw new ApiError(403, "Origem da solicitação não permitida.", "CSRF");
    }
  } catch (err) {
    if (err instanceof ApiError) throw err;
    throw new ApiError(403, "Origem da solicitação inválida.", "CSRF");
  }
}

async function readJsonBody(request) {
  const length = Number(request.headers.get("content-length") || 0);
  if (length > MAX_BODY_BYTES) {
    throw new ApiError(413, "Os dados enviados excedem o limite permitido.", "PAYLOAD_TOO_LARGE");
  }
  const text = await request.text();
  if (text.length > MAX_BODY_BYTES) {
    throw new ApiError(413, "Os dados enviados excedem o limite permitido.", "PAYLOAD_TOO_LARGE");
  }
  if (!text) return {};
  try {
    const parsed = JSON.parse(text);
    return parsed && typeof parsed === "object" && !Array.isArray(parsed) ? parsed : {};
  } catch {
    throw new ApiError(400, "Formato de dados inválido.", "BAD_JSON");
  }
}

// --- Password Hashing for Local Dev Store ---
function hashPasswordPbkdf2(password) {
  const salt = crypto.randomBytes(16);
  const iterations = 120000;
  const derived = crypto.pbkdf2Sync(password, salt, iterations, 32, "sha256");
  return `pbkdf2$${iterations}$${salt.toString("hex")}$${derived.toString("hex")}`;
}

function verifyPasswordPbkdf2(password, stored) {
  if (typeof password !== "string" || typeof stored !== "string") return false;
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10000) return false;
  const salt = Buffer.from(parts[2], "hex");
  const expected = Buffer.from(parts[3], "hex");
  const derived = crypto.pbkdf2Sync(password, salt, iterations, expected.length, "sha256");
  return derived.length === expected.length && crypto.timingSafeEqual(derived, expected);
}

function sha256Hex(value) {
  return crypto.createHash("sha256").update(value, "utf8").digest("hex");
}

function sanitizePublicUser(row) {
  if (!row) return null;
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt,
    approvedAt: row.approvedAt || null,
    lastLoginAt: row.lastLoginAt || null,
  };
}

// --- Local Dev File Store (used automatically when running locally without Supabase env vars) ---
function readLocalStore() {
  const nowIso = new Date().toISOString();
  const seedAdmin = {
    id: "00000000-0000-4000-8000-000000000001",
    username: PRINCIPAL_ADMIN_LOGIN,
    passwordHash: PRINCIPAL_ADMIN_SEED_HASH,
    role: "super_admin",
    status: "approved",
    createdAt: nowIso,
    approvedAt: nowIso,
    lastLoginAt: null,
  };

  try {
    if (fs.existsSync(LOCAL_STORE_FILE)) {
      const parsed = JSON.parse(fs.readFileSync(LOCAL_STORE_FILE, "utf8"));
      const users = Array.isArray(parsed.users) ? parsed.users : [];
      if (!users.some((u) => u.username === PRINCIPAL_ADMIN_LOGIN)) {
        users.unshift(seedAdmin);
      } else {
        for (const u of users) {
          if (u.username === PRINCIPAL_ADMIN_LOGIN) {
            u.role = "super_admin";
            u.status = "approved";
          }
        }
      }
      return {
        users,
        sessions: Array.isArray(parsed.sessions) ? parsed.sessions : [],
        goal: Number(parsed.goal) >= 50000 ? Number(parsed.goal) : 260000,
      };
    }
  } catch {}

  return {
    users: [seedAdmin],
    sessions: [],
    goal: 260000,
  };
}

function writeLocalStore(store) {
  fs.mkdirSync(LOCAL_STORE_DIR, { recursive: true });
  fs.writeFileSync(LOCAL_STORE_FILE, JSON.stringify(store, null, 2), "utf8");
}

function localSessionUser(store, rawToken) {
  if (!rawToken) return null;
  const tokenHash = sha256Hex(rawToken);
  const now = Date.now();
  store.sessions = store.sessions.filter((s) => new Date(s.expiresAt).getTime() > now);
  const session = store.sessions.find((s) => s.tokenHash === tokenHash);
  if (!session) return null;
  const user = store.users.find((u) => u.id === session.userId && u.status === "approved");
  return user || null;
}

// --- Supabase RPC Caller ---
async function callSupabaseRpc(config, fnName, params) {
  const res = await fetch(`${config.url}/rest/v1/rpc/${fnName}`, {
    method: "POST",
    headers: {
      apikey: config.key,
      Authorization: `Bearer ${config.key}`,
      "Content-Type": "application/json",
      Accept: "application/json",
    },
    body: JSON.stringify(params),
  });
  const text = await res.text();
  let data = null;
  try {
    data = text ? JSON.parse(text) : null;
  } catch {
    data = null;
  }
  if (!res.ok) {
    const msg =
      data?.message ||
      data?.hint ||
      data?.details ||
      "Erro ao comunicar com o banco Supabase. Verifique se o supabase/schema.sql foi executado.";
    throw new ApiError(502, msg, "SUPABASE_ERROR");
  }
  return data;
}

function statusFromCode(code) {
  switch (code) {
    case "INVALID_CREDENTIALS":
    case "UNAUTHORIZED":
      return 401;
    case "PENDING_APPROVAL":
    case "BLOCKED":
    case "FORBIDDEN":
    case "PROTECTED":
      return 403;
    case "NOT_FOUND":
      return 404;
    case "USERNAME_TAKEN":
      return 409;
    default:
      return 400;
  }
}

function validateRegistrationInput(body) {
  const username = String(body.username || "").trim().toLowerCase();
  const password = typeof body.password === "string" ? body.password : "";
  const confirmPassword = typeof body.confirmPassword === "string" ? body.confirmPassword : "";

  if (username.length < 3 || username.length > 40) {
    throw new ApiError(
      400,
      "Escolha um nome de usuário entre 3 e 40 caracteres.",
      "INVALID_USERNAME"
    );
  }
  if (!/^[a-z0-9][a-z0-9._@-]*$/.test(username)) {
    throw new ApiError(
      400,
      "Use apenas letras, números, ponto, hífen ou underline no usuário (sem espaços).",
      "INVALID_USERNAME"
    );
  }
  if (password.length < 6 || password.length > 128) {
    throw new ApiError(400, "A senha precisa ter pelo menos 6 caracteres.", "INVALID_PASSWORD");
  }
  if (password !== confirmPassword) {
    throw new ApiError(
      400,
      "As senhas digitadas não conferem. Confirme a mesma senha nos dois campos.",
      "PASSWORD_MISMATCH"
    );
  }

  return { username, password };
}

function resolveAction(url) {
  const explicit = (url.searchParams.get("action") || "").trim().toLowerCase();
  if (explicit) return explicit;
  const cleaned = url.pathname.replace(/\/+$/, "");
  const match = cleaned.match(/^\/api\/admin\/([a-z0-9-]+)$/i);
  return match ? match[1].toLowerCase() : "session";
}

export async function handleAdminApi(request) {
  const cookies = [];
  try {
    const url = new URL(request.url);
    const action = resolveAction(url);

    if (!["GET", "POST"].includes(request.method)) {
      throw new ApiError(405, "Método não permitido.", "METHOD_NOT_ALLOWED");
    }
    if (request.method === "POST") {
      validateSameOrigin(request);
    }

    const supabase = getSupabaseConfig();
    const isVercelWithoutSupabase = !supabase && Boolean(process.env.VERCEL);

    // If deployed on Vercel before SUPABASE_URL is configured, signal clean browser fallback mode
    if (isVercelWithoutSupabase) {
      if (action === "session" && request.method === "GET") {
        return jsonResponse({ mode: "browser_fallback", user: null, goal: 260000 });
      }
      throw new ApiError(
        503,
        "Banco Supabase ainda não configurado nas variáveis da Vercel.",
        "BROWSER_FALLBACK"
      );
    }

    const rawToken = readSessionToken(request);

    // =========================================================================
    // MODE 1: SUPABASE PRODUCTION BACKEND
    // =========================================================================
    if (supabase) {
      if (request.method === "GET" && action === "session") {
        const result = await callSupabaseRpc(supabase, "admin_get_session", {
          p_token: rawToken,
        });
        if (rawToken && !result?.user) {
          cookies.push(buildClearedCookie(request));
        }
        return jsonResponse(
          {
            mode: "supabase",
            user: result?.user || null,
            goal: result?.goal || 260000,
          },
          200,
          cookies
        );
      }

      if (request.method === "POST" && action === "register") {
        const body = await readJsonBody(request);
        const { username, password } = validateRegistrationInput(body);
        const result = await callSupabaseRpc(supabase, "admin_register", {
          p_username: username,
          p_password: password,
        });
        if (!result?.ok) {
          throw new ApiError(
            statusFromCode(result?.code),
            result?.error || "Não foi possível criar a conta.",
            result?.code
          );
        }
        return jsonResponse(
          {
            ok: true,
            username: result.username,
            status: "pending",
          },
          201
        );
      }

      if (request.method === "POST" && action === "login") {
        const body = await readJsonBody(request);
        const identifier = String(body.identifier || "").trim().toLowerCase();
        const password = typeof body.password === "string" ? body.password : "";
        if (!identifier || !password) {
          throw new ApiError(400, "Informe seu usuário e sua senha.", "MISSING_FIELDS");
        }
        const result = await callSupabaseRpc(supabase, "admin_login", {
          p_identifier: identifier,
          p_password: password,
        });
        if (!result?.ok) {
          throw new ApiError(
            statusFromCode(result?.code),
            result?.error || "Usuário ou senha incorretos.",
            result?.code || "INVALID_CREDENTIALS",
            result?.username ? { username: result.username } : {}
          );
        }
        cookies.push(buildSessionCookie(request, result.token));
        return jsonResponse(
          {
            ok: true,
            mode: "supabase",
            user: result.user,
            goal: result.goal || 260000,
          },
          200,
          cookies
        );
      }

      if (request.method === "POST" && action === "logout") {
        if (rawToken) {
          await callSupabaseRpc(supabase, "admin_logout", { p_token: rawToken }).catch(() => {});
        }
        cookies.push(buildClearedCookie(request));
        return jsonResponse({ ok: true }, 200, cookies);
      }

      if (request.method === "GET" && action === "users") {
        const result = await callSupabaseRpc(supabase, "admin_list_users", {
          p_token: rawToken,
        });
        if (!result?.ok) {
          throw new ApiError(
            statusFromCode(result?.code),
            result?.error || "Acesso restrito ao administrador principal.",
            result?.code
          );
        }
        return jsonResponse({ ok: true, users: result.users || [] });
      }

      if (request.method === "POST" && action === "users-status") {
        const body = await readJsonBody(request);
        const userId = String(body.userId || "").trim();
        const status = String(body.status || "").trim();
        if (!userId || !["pending", "approved", "blocked"].includes(status)) {
          throw new ApiError(400, "Informe o usuário e o novo status.", "INVALID_INPUT");
        }
        const result = await callSupabaseRpc(supabase, "admin_set_user_status", {
          p_token: rawToken,
          p_user_id: userId,
          p_status: status,
        });
        if (!result?.ok) {
          throw new ApiError(
            statusFromCode(result?.code),
            result?.error || "Não foi possível atualizar o acesso.",
            result?.code
          );
        }
        return jsonResponse({ ok: true, user: result.user });
      }

      if (request.method === "POST" && action === "users-delete") {
        const body = await readJsonBody(request);
        const userId = String(body.userId || "").trim();
        if (!userId) {
          throw new ApiError(400, "Informe a conta a ser removida.", "INVALID_INPUT");
        }
        const result = await callSupabaseRpc(supabase, "admin_delete_user", {
          p_token: rawToken,
          p_user_id: userId,
        });
        if (!result?.ok) {
          throw new ApiError(
            statusFromCode(result?.code),
            result?.error || "Não foi possível remover a conta.",
            result?.code
          );
        }
        return jsonResponse({ ok: true });
      }

      if (request.method === "POST" && action === "goal") {
        const body = await readJsonBody(request);
        const amount = Math.round(Number(body.amount));
        if (!Number.isFinite(amount) || amount < 50000) {
          throw new ApiError(
            400,
            "A meta mensal precisa ser de pelo menos R$ 50.000.",
            "INVALID_GOAL"
          );
        }
        const result = await callSupabaseRpc(supabase, "admin_set_goal", {
          p_token: rawToken,
          p_amount: amount,
        });
        if (!result?.ok) {
          throw new ApiError(
            statusFromCode(result?.code),
            result?.error || "Não foi possível salvar a meta.",
            result?.code
          );
        }
        return jsonResponse({ ok: true, goal: result.goal });
      }

      throw new ApiError(404, "Rota não encontrada.", "NOT_FOUND");
    }

    // =========================================================================
    // MODE 2: LOCAL DEVELOPMENT FILE STORE (automatic in npm run dev / preview)
    // =========================================================================
    const store = readLocalStore();

    if (request.method === "GET" && action === "session") {
      const user = localSessionUser(store, rawToken);
      writeLocalStore(store);
      if (rawToken && !user) {
        cookies.push(buildClearedCookie(request));
      }
      return jsonResponse(
        {
          mode: "local_file",
          user: sanitizePublicUser(user),
          goal: store.goal,
        },
        200,
        cookies
      );
    }

    if (request.method === "POST" && action === "register") {
      const body = await readJsonBody(request);
      const { username, password } = validateRegistrationInput(body);
      if (store.users.some((u) => u.username === username)) {
        throw new ApiError(
          409,
          "Este nome de usuário já está em uso. Escolha outro.",
          "USERNAME_TAKEN"
        );
      }
      store.users.push({
        id: crypto.randomUUID(),
        username,
        passwordHash: hashPasswordPbkdf2(password),
        role: "member",
        status: "pending",
        createdAt: new Date().toISOString(),
        approvedAt: null,
        lastLoginAt: null,
      });
      writeLocalStore(store);
      return jsonResponse({ ok: true, username, status: "pending" }, 201);
    }

    if (request.method === "POST" && action === "login") {
      const body = await readJsonBody(request);
      const identifier = String(body.identifier || "").trim().toLowerCase();
      const password = typeof body.password === "string" ? body.password : "";
      if (!identifier || !password) {
        throw new ApiError(400, "Informe seu usuário e sua senha.", "MISSING_FIELDS");
      }
      const user = store.users.find((u) => u.username === identifier);
      if (!user || !verifyPasswordPbkdf2(password, user.passwordHash)) {
        throw new ApiError(401, "Usuário ou senha incorretos.", "INVALID_CREDENTIALS");
      }
      if (user.status === "pending") {
        throw new ApiError(
          403,
          "Sua conta ainda aguarda liberação do administrador principal (valdickalves19@gmail.com).",
          "PENDING_APPROVAL",
          { username: user.username }
        );
      }
      if (user.status !== "approved") {
        throw new ApiError(
          403,
          "O acesso desta conta não foi autorizado pelo administrador principal.",
          "BLOCKED"
        );
      }
      const token = crypto.randomBytes(32).toString("hex");
      store.sessions.push({
        tokenHash: sha256Hex(token),
        userId: user.id,
        expiresAt: new Date(Date.now() + COOKIE_MAX_AGE * 1000).toISOString(),
      });
      user.lastLoginAt = new Date().toISOString();
      writeLocalStore(store);
      cookies.push(buildSessionCookie(request, token));
      return jsonResponse(
        {
          ok: true,
          mode: "local_file",
          user: sanitizePublicUser(user),
          goal: store.goal,
        },
        200,
        cookies
      );
    }

    if (request.method === "POST" && action === "logout") {
      if (rawToken) {
        const tokenHash = sha256Hex(rawToken);
        store.sessions = store.sessions.filter((s) => s.tokenHash !== tokenHash);
        writeLocalStore(store);
      }
      cookies.push(buildClearedCookie(request));
      return jsonResponse({ ok: true }, 200, cookies);
    }

    const caller = localSessionUser(store, rawToken);
    if (!caller) {
      throw new ApiError(401, "Sua sessão expirou. Entre novamente.", "UNAUTHORIZED");
    }

    if (request.method === "POST" && action === "goal") {
      const body = await readJsonBody(request);
      const amount = Math.round(Number(body.amount));
      if (!Number.isFinite(amount) || amount < 50000) {
        throw new ApiError(
          400,
          "A meta mensal precisa ser de pelo menos R$ 50.000.",
          "INVALID_GOAL"
        );
      }
      store.goal = amount;
      writeLocalStore(store);
      return jsonResponse({ ok: true, goal: amount });
    }

    if (caller.role !== "super_admin") {
      throw new ApiError(
        403,
        "Apenas o administrador principal pode gerenciar acessos.",
        "FORBIDDEN"
      );
    }

    if (request.method === "GET" && action === "users") {
      const orderRank = { pending: 0, approved: 1, blocked: 2 };
      const sorted = [...store.users]
        .sort((a, b) => {
          const statusDiff = (orderRank[a.status] ?? 9) - (orderRank[b.status] ?? 9);
          if (statusDiff !== 0) return statusDiff;
          if (a.role !== b.role) return a.role === "super_admin" ? -1 : 1;
          return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
        })
        .map(sanitizePublicUser);
      return jsonResponse({ ok: true, users: sorted });
    }

    if (request.method === "POST" && action === "users-status") {
      const body = await readJsonBody(request);
      const userId = String(body.userId || "").trim();
      const status = String(body.status || "").trim();
      if (!userId || !["pending", "approved", "blocked"].includes(status)) {
        throw new ApiError(400, "Informe o usuário e o novo status.", "INVALID_INPUT");
      }
      const target = store.users.find((u) => u.id === userId);
      if (!target) throw new ApiError(404, "Conta não encontrada.", "NOT_FOUND");
      if (target.role === "super_admin") {
        throw new ApiError(
          403,
          "A conta do administrador principal não pode ser alterada.",
          "PROTECTED"
        );
      }
      target.status = status;
      if (status === "approved") {
        target.approvedAt = new Date().toISOString();
      } else {
        store.sessions = store.sessions.filter((s) => s.userId !== target.id);
      }
      writeLocalStore(store);
      return jsonResponse({ ok: true, user: sanitizePublicUser(target) });
    }

    if (request.method === "POST" && action === "users-delete") {
      const body = await readJsonBody(request);
      const userId = String(body.userId || "").trim();
      const target = store.users.find((u) => u.id === userId);
      if (!target) throw new ApiError(404, "Conta não encontrada.", "NOT_FOUND");
      if (target.role === "super_admin") {
        throw new ApiError(
          403,
          "A conta do administrador principal não pode ser excluída.",
          "PROTECTED"
        );
      }
      store.users = store.users.filter((u) => u.id !== userId);
      store.sessions = store.sessions.filter((s) => s.userId !== userId);
      writeLocalStore(store);
      return jsonResponse({ ok: true });
    }

    throw new ApiError(404, "Rota não encontrada.", "NOT_FOUND");
  } catch (error) {
    if (error instanceof ApiError) {
      return jsonResponse(
        { error: error.message, code: error.code, ...error.extra },
        error.status,
        cookies
      );
    }
    return jsonResponse(
      { error: "Não foi possível concluir a solicitação.", code: "INTERNAL_ERROR" },
      500,
      cookies
    );
  }
}

export default { fetch: handleAdminApi };
