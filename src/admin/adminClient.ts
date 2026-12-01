import type { AccountStatus, AdminUser, StorageMode } from "./types";

const PRINCIPAL_ADMIN_LOGIN = "valdickalves19@gmail.com";
const PRINCIPAL_ADMIN_SEED_HASH =
  "pbkdf2$120000$9f4b2e81c7d340a6e51928374650bcda$0f705f924231c8287baf301cd3950a91e7a6647bf4ec1e3f41f72b77848dd08a";

const FALLBACK_STORE_KEY = "mepriv_admin_fallback_store_v1";
const FALLBACK_SESSION_KEY = "mepriv_admin_fallback_session_v1";

export class AdminAuthError extends Error {
  code: string;
  username?: string;

  constructor(message: string, code = "ERROR", username?: string) {
    super(message);
    this.name = "AdminAuthError";
    this.code = code;
    this.username = username;
  }
}

interface FallbackUserRow extends AdminUser {
  passwordHash: string;
}

interface FallbackStore {
  users: FallbackUserRow[];
  goal: number;
}

let activeMode: StorageMode = "local_file";

function hexFromBytes(bytes: Uint8Array): string {
  return Array.from(bytes)
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function bytesFromHex(hex: string): Uint8Array {
  const clean = hex.length % 2 === 0 ? hex : `0${hex}`;
  const out = new Uint8Array(clean.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(clean.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

async function derivePbkdf2Hex(
  password: string,
  saltHex: string,
  iterations: number
): Promise<string> {
  const enc = new TextEncoder();
  const keyMaterial = await crypto.subtle.importKey(
    "raw",
    enc.encode(password),
    "PBKDF2",
    false,
    ["deriveBits"]
  );
  const saltBytes = bytesFromHex(saltHex);
  const bits = await crypto.subtle.deriveBits(
    {
      name: "PBKDF2",
      salt: saltBytes.buffer.slice(
        saltBytes.byteOffset,
        saltBytes.byteOffset + saltBytes.byteLength
      ) as ArrayBuffer,
      iterations,
      hash: "SHA-256",
    },
    keyMaterial,
    256
  );
  return hexFromBytes(new Uint8Array(bits));
}

async function hashPasswordBrowser(password: string): Promise<string> {
  const salt = new Uint8Array(16);
  crypto.getRandomValues(salt);
  const saltHex = hexFromBytes(salt);
  const iterations = 120000;
  const hashHex = await derivePbkdf2Hex(password, saltHex, iterations);
  return `pbkdf2$${iterations}$${saltHex}$${hashHex}`;
}

async function verifyPasswordBrowser(password: string, stored: string): Promise<boolean> {
  const parts = stored.split("$");
  if (parts.length !== 4 || parts[0] !== "pbkdf2") return false;
  const iterations = Number(parts[1]);
  if (!Number.isFinite(iterations) || iterations < 10000) return false;
  const derived = await derivePbkdf2Hex(password, parts[2], iterations);
  if (derived.length !== parts[3].length) return false;
  let diff = 0;
  for (let i = 0; i < derived.length; i++) {
    diff |= derived.charCodeAt(i) ^ parts[3].charCodeAt(i);
  }
  return diff === 0;
}

function stripHash(row: FallbackUserRow): AdminUser {
  return {
    id: row.id,
    username: row.username,
    role: row.role,
    status: row.status,
    createdAt: row.createdAt,
    approvedAt: row.approvedAt,
    lastLoginAt: row.lastLoginAt,
  };
}

function readFallbackStore(): FallbackStore {
  const nowIso = new Date().toISOString();
  const seedAdmin: FallbackUserRow = {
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
    const raw = localStorage.getItem(FALLBACK_STORE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as Partial<FallbackStore>;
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
        goal: Number(parsed.goal) >= 50000 ? Number(parsed.goal) : 260000,
      };
    }
  } catch {
    // Ignore storage read errors
  }

  return { users: [seedAdmin], goal: 260000 };
}

function writeFallbackStore(store: FallbackStore): void {
  try {
    localStorage.setItem(FALLBACK_STORE_KEY, JSON.stringify(store));
  } catch {
    // Ignore storage write errors
  }
}

function readFallbackSessionUser(store: FallbackStore): FallbackUserRow | null {
  try {
    const userId = localStorage.getItem(FALLBACK_SESSION_KEY);
    if (!userId) return null;
    const found = store.users.find((u) => u.id === userId && u.status === "approved");
    if (!found) {
      localStorage.removeItem(FALLBACK_SESSION_KEY);
      return null;
    }
    return found;
  } catch {
    return null;
  }
}

async function requestApi<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    credentials: "same-origin",
    headers: {
      Accept: "application/json",
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    throw new AdminAuthError(
      data.error || "Não foi possível concluir a solicitação.",
      data.code || "ERROR",
      data.username
    );
  }
  return data as T;
}

export async function fetchAdminSession(): Promise<{
  mode: StorageMode;
  user: AdminUser | null;
  goal: number;
}> {
  try {
    const data = await requestApi<{
      mode: StorageMode;
      user: AdminUser | null;
      goal?: number;
    }>("/api/admin/session");

    activeMode = data.mode || "local_file";

    if (activeMode === "browser_fallback") {
      const store = readFallbackStore();
      const user = readFallbackSessionUser(store);
      return {
        mode: "browser_fallback",
        user: user ? stripHash(user) : null,
        goal: store.goal,
      };
    }

    return {
      mode: activeMode,
      user: data.user,
      goal: data.goal && data.goal >= 50000 ? data.goal : 260000,
    };
  } catch {
    activeMode = "browser_fallback";
    const store = readFallbackStore();
    const user = readFallbackSessionUser(store);
    return {
      mode: "browser_fallback",
      user: user ? stripHash(user) : null,
      goal: store.goal,
    };
  }
}

export async function loginAdmin(
  identifier: string,
  password: string
): Promise<{ user: AdminUser; goal: number; mode: StorageMode }> {
  const normalized = identifier.trim().toLowerCase();
  if (!normalized || !password) {
    throw new AdminAuthError("Informe seu usuário e sua senha.", "MISSING_FIELDS");
  }

  if (activeMode !== "browser_fallback") {
    const data = await requestApi<{
      user: AdminUser;
      goal: number;
      mode: StorageMode;
    }>("/api/admin/login", {
      method: "POST",
      body: JSON.stringify({ identifier: normalized, password }),
    });
    activeMode = data.mode || activeMode;
    return data;
  }

  const store = readFallbackStore();
  const found = store.users.find((u) => u.username === normalized);
  if (!found || !(await verifyPasswordBrowser(password, found.passwordHash))) {
    throw new AdminAuthError("Usuário ou senha incorretos.", "INVALID_CREDENTIALS");
  }
  if (found.status === "pending") {
    throw new AdminAuthError(
      "Sua conta ainda aguarda liberação do administrador principal (valdickalves19@gmail.com).",
      "PENDING_APPROVAL",
      found.username
    );
  }
  if (found.status !== "approved") {
    throw new AdminAuthError(
      "O acesso desta conta não foi autorizado pelo administrador principal.",
      "BLOCKED"
    );
  }
  found.lastLoginAt = new Date().toISOString();
  writeFallbackStore(store);
  try {
    localStorage.setItem(FALLBACK_SESSION_KEY, found.id);
  } catch {}
  return { user: stripHash(found), goal: store.goal, mode: "browser_fallback" };
}

export async function registerAdminAccount(
  username: string,
  password: string,
  confirmPassword: string
): Promise<{ username: string; status: AccountStatus }> {
  const normalized = username.trim().toLowerCase();

  if (normalized.length < 3 || normalized.length > 40) {
    throw new AdminAuthError(
      "Escolha um nome de usuário entre 3 e 40 caracteres.",
      "INVALID_USERNAME"
    );
  }
  if (!/^[a-z0-9][a-z0-9._@-]*$/.test(normalized)) {
    throw new AdminAuthError(
      "Use apenas letras, números, ponto, hífen ou underline no usuário (sem espaços).",
      "INVALID_USERNAME"
    );
  }
  if (password.length < 6 || password.length > 128) {
    throw new AdminAuthError("A senha precisa ter pelo menos 6 caracteres.", "INVALID_PASSWORD");
  }
  if (password !== confirmPassword) {
    throw new AdminAuthError(
      "As senhas digitadas não conferem. Confirme a mesma senha nos dois campos.",
      "PASSWORD_MISMATCH"
    );
  }

  if (activeMode !== "browser_fallback") {
    const data = await requestApi<{ username: string; status: AccountStatus }>(
      "/api/admin/register",
      {
        method: "POST",
        body: JSON.stringify({ username: normalized, password, confirmPassword }),
      }
    );
    return data;
  }

  const store = readFallbackStore();
  if (store.users.some((u) => u.username === normalized)) {
    throw new AdminAuthError(
      "Este nome de usuário já está em uso. Escolha outro.",
      "USERNAME_TAKEN"
    );
  }

  const passwordHash = await hashPasswordBrowser(password);
  store.users.push({
    id: crypto.randomUUID(),
    username: normalized,
    passwordHash,
    role: "member",
    status: "pending",
    createdAt: new Date().toISOString(),
    approvedAt: null,
    lastLoginAt: null,
  });
  writeFallbackStore(store);

  return { username: normalized, status: "pending" };
}

export async function logoutAdmin(): Promise<void> {
  if (activeMode !== "browser_fallback") {
    await requestApi("/api/admin/logout", { method: "POST", body: "{}" }).catch(() => {});
  }
  try {
    localStorage.removeItem(FALLBACK_SESSION_KEY);
  } catch {}
}

export async function listAdminUsers(): Promise<AdminUser[]> {
  if (activeMode !== "browser_fallback") {
    const data = await requestApi<{ users: AdminUser[] }>("/api/admin/users");
    return data.users;
  }

  const store = readFallbackStore();
  const caller = readFallbackSessionUser(store);
  if (!caller || caller.role !== "super_admin") {
    throw new AdminAuthError(
      "Apenas o administrador principal pode gerenciar acessos.",
      "FORBIDDEN"
    );
  }
  const rank: Record<AccountStatus, number> = { pending: 0, approved: 1, blocked: 2 };
  return [...store.users]
    .sort((a, b) => {
      const diff = rank[a.status] - rank[b.status];
      if (diff !== 0) return diff;
      if (a.role !== b.role) return a.role === "super_admin" ? -1 : 1;
      return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
    })
    .map(stripHash);
}

export async function updateAdminUserStatus(
  userId: string,
  status: AccountStatus
): Promise<AdminUser> {
  if (activeMode !== "browser_fallback") {
    const data = await requestApi<{ user: AdminUser }>("/api/admin/users-status", {
      method: "POST",
      body: JSON.stringify({ userId, status }),
    });
    return data.user;
  }

  const store = readFallbackStore();
  const caller = readFallbackSessionUser(store);
  if (!caller || caller.role !== "super_admin") {
    throw new AdminAuthError(
      "Apenas o administrador principal pode aprovar ou bloquear contas.",
      "FORBIDDEN"
    );
  }
  const target = store.users.find((u) => u.id === userId);
  if (!target) throw new AdminAuthError("Conta não encontrada.", "NOT_FOUND");
  if (target.role === "super_admin") {
    throw new AdminAuthError(
      "A conta do administrador principal não pode ser bloqueada.",
      "PROTECTED"
    );
  }
  target.status = status;
  if (status === "approved") {
    target.approvedAt = new Date().toISOString();
  }
  writeFallbackStore(store);
  return stripHash(target);
}

export async function deleteAdminUser(userId: string): Promise<void> {
  if (activeMode !== "browser_fallback") {
    await requestApi("/api/admin/users-delete", {
      method: "POST",
      body: JSON.stringify({ userId }),
    });
    return;
  }

  const store = readFallbackStore();
  const caller = readFallbackSessionUser(store);
  if (!caller || caller.role !== "super_admin") {
    throw new AdminAuthError(
      "Apenas o administrador principal pode remover contas.",
      "FORBIDDEN"
    );
  }
  const target = store.users.find((u) => u.id === userId);
  if (!target) throw new AdminAuthError("Conta não encontrada.", "NOT_FOUND");
  if (target.role === "super_admin") {
    throw new AdminAuthError(
      "A conta do administrador principal não pode ser excluída.",
      "PROTECTED"
    );
  }
  store.users = store.users.filter((u) => u.id !== userId);
  writeFallbackStore(store);
}

export async function saveMonthlyGoal(amount: number): Promise<number> {
  const parsed = Math.round(Number(amount));
  if (!Number.isFinite(parsed) || parsed < 50000) {
    throw new AdminAuthError(
      "A meta mensal precisa ser de pelo menos R$ 50.000.",
      "INVALID_GOAL"
    );
  }

  if (activeMode !== "browser_fallback") {
    const data = await requestApi<{ goal: number }>("/api/admin/goal", {
      method: "POST",
      body: JSON.stringify({ amount: parsed }),
    });
    return data.goal;
  }

  const store = readFallbackStore();
  store.goal = parsed;
  writeFallbackStore(store);
  return parsed;
}
