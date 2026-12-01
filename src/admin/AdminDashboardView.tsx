import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  deleteAdminUser,
  listAdminUsers,
  logoutAdmin,
  updateAdminUserStatus,
} from "./adminClient";
import type {
  AccountStatus,
  AdminUser,
  AdminViewKey,
  StorageMode,
} from "./types";

interface AdminDashboardViewProps {
  user: AdminUser;
  storageMode: StorageMode;
  onLoggedOut: () => void;
}

function getInitials(name: string): string {
  const cleaned = name.split("@")[0].replace(/[._-]+/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase() || "MP";
}

function getShortDisplayName(username: string): string {
  const base = username.split("@")[0].replace(/[._-]+/g, " ").trim();
  const first = base.split(/\s+/)[0] || username;
  return first.charAt(0).toUpperCase() + first.slice(1);
}

function formatDateTime(iso: string | null): string {
  if (!iso) return "—";
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return "—";
  return d.toLocaleString("pt-BR", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

const CRUMB_LABEL: Record<AdminViewKey, string> = {
  overview: "Seu espaço",
  pages: "Minhas páginas",
  tracking: "Leads e localização",
  approvals: "Aprovações de acesso",
};

export function AdminDashboardView({
  user,
  storageMode,
  onLoggedOut,
}: AdminDashboardViewProps) {
  const isSuperAdmin = user.role === "super_admin";

  const [view, setView] = useState<AdminViewKey>("overview");
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Leads e localização filters (same structure as Privame Links renderTracking)
  const [trackingDays, setTrackingDays] = useState<1 | 7 | 30>(7);
  const [trackingCountry, setTrackingCountry] = useState("");
  const [trackingUpdatedTime, setTrackingUpdatedTime] = useState(() =>
    new Date().toLocaleTimeString("pt-BR", {
      hour: "2-digit",
      minute: "2-digit",
    })
  );

  // User approvals state (exclusive to principal admin valdickalves19@gmail.com)
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userFilter, setUserFilter] = useState<"all" | AccountStatus>("all");
  const [userSearch, setUserSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Toast notification
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2700);
  }, []);

  const refreshUsers = useCallback(async () => {
    if (!isSuperAdmin) return;
    setLoadingUsers(true);
    try {
      const list = await listAdminUsers();
      setUsers(list);
    } catch (err) {
      if (err instanceof Error) showToast(err.message);
    } finally {
      setLoadingUsers(false);
    }
  }, [isSuperAdmin, showToast]);

  useEffect(() => {
    refreshUsers();
  }, [refreshUsers]);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setSidebarOpen(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const pendingUsersCount = useMemo(
    () => users.filter((u) => u.status === "pending").length,
    [users]
  );

  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter !== "all" && u.status !== userFilter) return false;
      if (query && !u.username.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [users, userFilter, userSearch]);

  const primaryDomain = useMemo(() => {
    if (typeof window === "undefined") return "mepriv.com";
    const host = window.location.hostname;
    if (host === "localhost" || host === "127.0.0.1") return "mepriv.com";
    return host;
  }, []);

  function selectView(nextView: AdminViewKey) {
    setView(nextView);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (nextView === "approvals") {
      refreshUsers();
    }
  }

  async function handleUserStatus(target: AdminUser, nextStatus: AccountStatus) {
    setBusyUserId(target.id);
    try {
      const updated = await updateAdminUserStatus(target.id, nextStatus);
      setUsers((prev) => prev.map((u) => (u.id === updated.id ? updated : u)));
      showToast(
        nextStatus === "approved"
          ? `Acesso liberado para ${target.username}.`
          : `Acesso bloqueado para ${target.username}.`
      );
    } catch (err) {
      if (err instanceof Error) showToast(err.message);
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleDeleteUser(target: AdminUser) {
    if (
      !window.confirm(
        `Remover definitivamente a conta "${target.username}"? Esta ação não pode ser desfeita.`
      )
    ) {
      return;
    }
    setBusyUserId(target.id);
    try {
      await deleteAdminUser(target.id);
      setUsers((prev) => prev.filter((u) => u.id !== target.id));
      showToast(`Conta ${target.username} removida.`);
    } catch (err) {
      if (err instanceof Error) showToast(err.message);
    } finally {
      setBusyUserId(null);
    }
  }

  async function handleLogout() {
    await logoutAdmin();
    onLoggedOut();
  }

  return (
    <div className="min-h-screen bg-[#F7FAFE] text-ink">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Fechar menu"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-ink/40 backdrop-blur-[2px] lg:hidden"
        />
      )}

      <div className="min-h-screen lg:grid lg:grid-cols-[252px_minmax(0,1fr)]">
        {/* Sidebar modeled directly on Privame Links sidebar + mepriv Home palette */}
        <aside
          aria-label="Navegação principal"
          className={`fixed inset-y-0 left-0 z-50 flex w-[264px] flex-col border-r border-slate-200/80 bg-white px-4 pb-5 pt-7 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between px-2.5">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                selectView("overview");
              }}
              aria-label="mepriv links, painel"
              className="inline-flex items-center gap-2.5"
            >
              <img
                src="/brand/logo-mepriv.png"
                alt="mepriv"
                className="h-9 w-auto"
              />
              <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700">
                links
              </span>
            </a>

            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              aria-label="Fechar menu"
              className="grid h-8 w-8 place-items-center rounded-full bg-slate-100 text-ink/70 lg:hidden"
            >
              ✕
            </button>
          </div>

          <div className="mt-9 px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-ink/40">
            Seu espaço
          </div>

          <nav className="mt-2.5 grid gap-1" aria-label="Menu do painel">
            <button
              id="nav-overview"
              type="button"
              onClick={() => selectView("overview")}
              className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-left text-[13px] transition ${
                view === "overview"
                  ? "bg-brand-50 font-bold text-brand-700"
                  : "font-semibold text-ink/65 hover:bg-mist/70 hover:text-ink"
              }`}
            >
              <span className="w-5 text-center text-[15px]" aria-hidden="true">
                ◫
              </span>
              Visão geral
            </button>

            <button
              id="nav-pages"
              type="button"
              onClick={() => selectView("pages")}
              className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-left text-[13px] transition ${
                view === "pages"
                  ? "bg-brand-50 font-bold text-brand-700"
                  : "font-semibold text-ink/65 hover:bg-mist/70 hover:text-ink"
              }`}
            >
              <span className="w-5 text-center text-[15px]" aria-hidden="true">
                ↗
              </span>
              Minhas páginas
            </button>

            <button
              id="nav-tracking"
              type="button"
              onClick={() => selectView("tracking")}
              className={`flex min-h-[42px] items-center gap-3 rounded-xl px-3 text-left text-[13px] transition ${
                view === "tracking"
                  ? "bg-brand-50 font-bold text-brand-700"
                  : "font-semibold text-ink/65 hover:bg-mist/70 hover:text-ink"
              }`}
            >
              <span className="w-5 text-center text-[15px]" aria-hidden="true">
                ◎
              </span>
              Leads e localização
            </button>

            {isSuperAdmin && (
              <button
                id="nav-approvals"
                type="button"
                onClick={() => selectView("approvals")}
                className={`flex min-h-[42px] items-center justify-between rounded-xl px-3 text-left text-[13px] transition ${
                  view === "approvals"
                    ? "bg-brand-50 font-bold text-brand-700"
                    : "font-semibold text-ink/65 hover:bg-mist/70 hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className="w-5 text-center text-[15px]" aria-hidden="true">
                    ✓
                  </span>
                  Aprovações
                </span>
                {pendingUsersCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">
                    {pendingUsersCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          {/* Sidebar Bottom matching Privame Links sidebar-help + account-card */}
          <div className="mt-auto pt-6">
            <div className="mb-4 rounded-2xl border border-brand-100 bg-brand-50/55 p-3.5">
              <strong className="block text-xs font-bold text-ink">
                Feito para compartilhar
              </strong>
              <p className="mt-1 text-[11px] leading-relaxed text-ink/60">
                Seu endereço curto fica pronto para colocar na bio das suas redes.
              </p>
            </div>

            <div className="flex items-center gap-2.5 border-t border-slate-100 px-1.5 pt-3.5">
              <div className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-100 text-xs font-bold uppercase text-brand-700">
                {getInitials(user.username)}
              </div>
              <div className="min-w-0 flex-1">
                <strong
                  className="block truncate text-xs font-bold text-ink"
                  title={user.username}
                >
                  {getShortDisplayName(user.username)}
                </strong>
                <span
                  className="block truncate text-[11px] text-ink/50"
                  title={user.username}
                >
                  {user.username}
                </span>
              </div>
              <button
                id="logout-button"
                type="button"
                onClick={handleLogout}
                title="Sair da conta"
                aria-label="Sair da conta"
                className="rounded-lg px-2.5 py-1.5 text-xs font-semibold text-ink/60 transition hover:bg-rose-50 hover:text-rose-600"
              >
                Sair
              </button>
            </div>
          </div>
        </aside>

        {/* Main Area */}
        <div className="min-w-0">
          {/* Topbar matching Privame Links shell topbar */}
          <header className="sticky top-0 z-30 flex min-h-[72px] items-center justify-between border-b border-slate-200/75 bg-white/90 px-5 backdrop-blur lg:px-10">
            <div className="flex items-center gap-3">
              <button
                id="mobile-sidebar-toggle"
                type="button"
                aria-label="Abrir menu"
                aria-expanded={sidebarOpen}
                onClick={() => setSidebarOpen(true)}
                className="grid h-9 w-9 place-items-center rounded-full bg-slate-100 text-ink lg:hidden"
              >
                <svg
                  viewBox="0 0 24 24"
                  className="h-5 w-5"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.8"
                  strokeLinecap="round"
                >
                  <path d="M4 6h16M4 12h16M4 18h16" />
                </svg>
              </button>

              <span className="text-xs font-medium text-ink/55">
                mepriv <span aria-hidden="true">/</span>{" "}
                <strong className="font-semibold text-ink">{CRUMB_LABEL[view]}</strong>
              </span>
            </div>

            <div className="flex items-center gap-3">
              {storageMode === "browser_fallback" && (
                <span className="hidden rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800 sm:inline-block">
                  Modo local (conecte o Supabase na Vercel)
                </span>
              )}
              <span className="hidden text-xs text-ink/45 md:inline">
                Um lugar só seu para compartilhar
              </span>
              <a
                href="/"
                className="inline-flex h-9 items-center rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-ink transition hover:border-brand-300 hover:text-brand-600"
              >
                Ver site
              </a>
            </div>
          </header>

          {/* Content Container */}
          <div className="mx-auto w-full max-w-[1120px] px-5 pb-16 pt-8 lg:px-10 lg:pt-10">
            {/* Pending Approvals Alert Banner for Principal Admin */}
            {isSuperAdmin && pendingUsersCount > 0 && view !== "approvals" && (
              <div className="mb-7 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[11px] font-bold text-white">
                    {pendingUsersCount}
                  </span>
                  <span>
                    {pendingUsersCount === 1
                      ? "Há 1 cadastro aguardando sua aprovação para acessar o painel."
                      : `Há ${pendingUsersCount} cadastros aguardando sua aprovação para acessar o painel.`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => selectView("approvals")}
                  className="rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                >
                  Liberar acessos →
                </button>
              </div>
            )}

            {/* =============================================================== */}
            {/* VISÃO GERAL & MINHAS PÁGINAS (Privame Links structure, link creation area empty) */}
            {/* =============================================================== */}
            {(view === "overview" || view === "pages") && (
              <div>
                <section className="mb-8 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h1 className="font-display text-[28px] font-bold tracking-[-0.025em] text-ink sm:text-[32px]">
                      {view === "pages"
                        ? "Minhas páginas"
                        : `Olá, ${getShortDisplayName(user.username)}`}
                    </h1>
                    <p className="mt-1 text-sm text-ink/60">
                      {view === "pages"
                        ? "Edite seus endereços e compartilhe sua presença."
                        : "Tudo que você compartilha, organizado em um só lugar."}
                    </p>
                  </div>
                </section>

                {/* 3 Summary Stat Cards identical to Privame Links */}
                {view === "overview" && (
                  <section
                    aria-label="Resumo"
                    className="mb-9 grid gap-4 sm:grid-cols-3"
                  >
                    <article className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_-22px_rgba(23,33,45,0.16)]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-brand-50"
                      />
                      <div className="relative z-10 text-xs font-semibold text-ink/55">
                        Páginas publicadas
                      </div>
                      <div className="relative z-10 mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                        0
                      </div>
                      <div className="relative z-10 mt-1.5 text-[11px] text-ink/45">
                        Seus espaços personalizados
                      </div>
                    </article>

                    <article className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_-22px_rgba(23,33,45,0.16)]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-brand-50"
                      />
                      <div className="relative z-10 text-xs font-semibold text-ink/55">
                        Cliques nos botões
                      </div>
                      <div className="relative z-10 mt-2.5 font-display text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                        0
                      </div>
                      <div className="relative z-10 mt-1.5 text-[11px] text-ink/45">
                        Acessos aos destinos configurados
                      </div>
                    </article>

                    <article className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_-22px_rgba(23,33,45,0.16)]">
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-brand-50"
                      />
                      <div className="relative z-10 text-xs font-semibold text-ink/55">
                        Endereço principal
                      </div>
                      <div className="relative z-10 mt-3 font-display text-xl font-bold tracking-[-0.02em] text-brand-600">
                        {primaryDomain}
                      </div>
                      <div className="relative z-10 mt-1.5 text-[11px] text-ink/45">
                        Sua marca em cada link
                      </div>
                    </article>
                  </section>
                )}

                {/* Empty Pages / Link Creation Slot (intentionally left empty for future link builder) */}
                <section aria-labelledby="pages-section-heading">
                  <div className="mb-3.5 flex items-center justify-between">
                    <h2
                      id="pages-section-heading"
                      className="font-display text-base font-bold tracking-[-0.015em] text-ink"
                    >
                      {view === "pages" ? "Todas as páginas" : "Suas páginas"}
                    </h2>
                    <span className="text-xs text-ink/45">0 páginas</span>
                  </div>

                  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white/80 px-6 py-16 text-center">
                    <div
                      aria-hidden="true"
                      className="grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-2xl font-bold text-brand-600"
                    >
                      ↗
                    </div>
                    <h3 className="mt-4 font-display text-lg font-bold text-ink">
                      Nenhuma página publicada ainda
                    </h3>
                    <p className="mt-2 max-w-sm text-xs leading-relaxed text-ink/55">
                      Esta área está pronta e reservada para suas páginas de links. Assim
                      que a criação de links for adicionada, seus endereços aparecerão aqui.
                    </p>
                  </div>
                </section>
              </div>
            )}

            {/* =============================================================== */}
            {/* LEADS E LOCALIZAÇÃO (Privame Links renderTracking structure) */}
            {/* =============================================================== */}
            {view === "tracking" && (
              <div>
                <section className="mb-6 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h1 className="font-display text-[28px] font-bold tracking-[-0.025em] text-ink sm:text-[32px]">
                      Leads e localização
                    </h1>
                    <p className="mt-1 text-sm text-ink/60">
                      Acompanhe as visitas e os cliques das suas páginas de links.
                    </p>
                  </div>
                </section>

                <div className="rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3.5 text-xs leading-relaxed text-ink/70">
                  Localização aproximada pelo IP, sem GPS. Um visitante não equivale a um
                  contato identificado. VPNs e redes móveis podem alterar a cidade; outro
                  navegador aparece como outro visitante.
                </div>

                {/* Tracking Filters */}
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    setTrackingUpdatedTime(
                      new Date().toLocaleTimeString("pt-BR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    );
                    showToast("Dados de rastreamento atualizados.");
                  }}
                  className="mt-6 flex flex-wrap items-end gap-3"
                >
                  <label className="grid min-w-[190px] flex-1 gap-1.5 text-xs font-semibold text-ink/70 sm:flex-initial">
                    Site
                    <select
                      id="tracking-site"
                      disabled
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-medium text-ink/60 outline-none"
                    >
                      <option value="">Nenhuma página vinculada</option>
                    </select>
                  </label>

                  <label className="grid min-w-[175px] flex-1 gap-1.5 text-xs font-semibold text-ink/70 sm:flex-initial">
                    Período
                    <select
                      id="tracking-days"
                      value={trackingDays}
                      onChange={(e) =>
                        setTrackingDays(Number(e.target.value) as 1 | 7 | 30)
                      }
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-ink outline-none focus:border-brand-500"
                    >
                      <option value={1}>Últimas 24 horas</option>
                      <option value={7}>Últimos 7 dias</option>
                      <option value={30}>Últimos 30 dias</option>
                    </select>
                  </label>

                  <label className="grid min-w-[175px] flex-1 gap-1.5 text-xs font-semibold text-ink/70 sm:flex-initial">
                    País
                    <select
                      id="tracking-country"
                      value={trackingCountry}
                      onChange={(e) => setTrackingCountry(e.target.value)}
                      className="h-11 rounded-xl border border-slate-200 bg-white px-3.5 text-xs font-semibold text-ink outline-none focus:border-brand-500"
                    >
                      <option value="">Todos os países</option>
                    </select>
                  </label>

                  <button
                    type="submit"
                    className="btn-primary h-11 px-6 text-xs"
                  >
                    Atualizar
                  </button>
                </form>

                {/* 4 Tracking Summary Cards identical to Privame Links */}
                <section
                  aria-label="Resumo de acessos"
                  className="mt-6 grid grid-cols-2 gap-3.5 lg:grid-cols-4"
                >
                  {[
                    ["Visitantes únicos", "0"],
                    ["Visitas à página", "0"],
                    ["Cliques no botão", "0"],
                    ["Visitantes que clicaram", "0%"],
                  ].map(([label, val]) => (
                    <article
                      key={label}
                      className="relative overflow-hidden rounded-2xl border border-slate-200/80 bg-white p-5 shadow-[0_10px_28px_-22px_rgba(23,33,45,0.16)]"
                    >
                      <div
                        aria-hidden="true"
                        className="pointer-events-none absolute -right-6 -top-8 h-20 w-20 rounded-full bg-brand-50"
                      />
                      <div className="relative z-10 text-xs font-semibold text-ink/55">
                        {label}
                      </div>
                      <div className="relative z-10 mt-2.5 font-display text-2xl font-bold tracking-[-0.03em] text-ink tabular-nums sm:text-3xl">
                        {val}
                      </div>
                    </article>
                  ))}
                </section>

                {/* Origem dos visitantes */}
                <section className="mt-8">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-ink">
                      Origem dos visitantes
                    </h2>
                    <span className="text-xs text-ink/45">
                      Todos os países no período
                    </span>
                  </div>
                  <div className="rounded-2xl border border-slate-200/80 bg-white px-5 py-6 text-xs text-ink/55">
                    Nenhum acesso registrado neste período.
                  </div>
                </section>

                {/* Visitantes recentes */}
                <section className="mt-8">
                  <div className="mb-3 flex items-center justify-between">
                    <h2 className="font-display text-base font-bold text-ink">
                      Visitantes recentes
                    </h2>
                    <span className="text-xs text-ink/45">
                      Até 100 visitantes · horário de Brasília
                    </span>
                  </div>
                  <div className="flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-white/80 px-6 py-12 text-center">
                    <h3 className="font-display text-base font-bold text-ink">
                      Nenhum visitante neste filtro
                    </h3>
                    <p className="mt-1.5 max-w-sm text-xs leading-relaxed text-ink/55">
                      Os acessos e cliques começarão a aparecer aqui assim que suas páginas
                      de links estiverem publicadas.
                    </p>
                  </div>
                </section>

                <p className="mt-5 text-xs leading-relaxed text-ink/45">
                  Atualizado às {trackingUpdatedTime}. Identificadores de navegador duram
                  até 30 dias; sem histórico de GPS ou localização em tempo real.
                </p>
              </div>
            )}

            {/* =============================================================== */}
            {/* APROVAÇÕES DE ACESSO (Exclusive to valdickalves19@gmail.com) */}
            {/* =============================================================== */}
            {view === "approvals" && isSuperAdmin && (
              <div>
                <section className="mb-7 flex flex-wrap items-start justify-between gap-4">
                  <div>
                    <h1 className="font-display text-[28px] font-bold tracking-[-0.025em] text-ink sm:text-[32px]">
                      Aprovações de acesso
                    </h1>
                    <p className="mt-1 text-sm text-ink/60">
                      Libere ou bloqueie contas criadas em mepriv.com/admin.
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => {
                      refreshUsers();
                      showToast("Lista de cadastros atualizada.");
                    }}
                    className="btn-outline h-10 px-5 text-xs"
                  >
                    Atualizar lista
                  </button>
                </section>

                {/* Status Summary Cards */}
                <div className="mb-6 grid grid-cols-2 gap-3.5 xl:grid-cols-4">
                  <article className="rounded-2xl border border-amber-200/85 bg-white p-5">
                    <span className="text-xs font-semibold text-amber-700">
                      Pendentes
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.filter((u) => u.status === "pending").length}
                    </p>
                  </article>
                  <article className="rounded-2xl border border-emerald-200/85 bg-white p-5">
                    <span className="text-xs font-semibold text-emerald-700">
                      Aprovados
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.filter((u) => u.status === "approved").length}
                    </p>
                  </article>
                  <article className="rounded-2xl border border-rose-200/85 bg-white p-5">
                    <span className="text-xs font-semibold text-rose-700">
                      Bloqueados
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.filter((u) => u.status === "blocked").length}
                    </p>
                  </article>
                  <article className="rounded-2xl border border-slate-200/85 bg-white p-5">
                    <span className="text-xs font-semibold text-ink/55">
                      Total de contas
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.length}
                    </p>
                  </article>
                </div>

                {/* Filter & Users List */}
                <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_10px_28px_-22px_rgba(23,33,45,0.16)]">
                  <div className="flex flex-wrap items-center justify-between gap-4">
                    <div className="flex flex-wrap items-center gap-2">
                      {(
                        [
                          ["all", "Todos"],
                          ["pending", "Pendentes"],
                          ["approved", "Aprovados"],
                          ["blocked", "Bloqueados"],
                        ] as const
                      ).map(([key, label]) => (
                        <button
                          key={key}
                          type="button"
                          onClick={() => setUserFilter(key)}
                          className={`h-9 rounded-full border px-4 text-xs font-semibold transition ${
                            userFilter === key
                              ? "border-brand-500 bg-brand-500 text-white"
                              : "border-slate-200 bg-white text-ink/70 hover:border-brand-200 hover:text-brand-600"
                          }`}
                        >
                          {label}
                        </button>
                      ))}
                    </div>

                    <div className="w-full sm:w-64">
                      <label htmlFor="search-users" className="sr-only">
                        Buscar usuário
                      </label>
                      <input
                        id="search-users"
                        type="search"
                        value={userSearch}
                        onChange={(e) => setUserSearch(e.target.value)}
                        placeholder="Buscar usuário…"
                        className="h-10 w-full rounded-full border border-slate-200 bg-mist/40 px-4 text-xs text-ink outline-none transition focus:border-brand-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {loadingUsers ? (
                    <div className="py-12 text-center text-sm text-ink/55">
                      Carregando contas…
                    </div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-mist/35 py-12 text-center">
                      <p className="font-display text-base font-semibold text-ink">
                        Nenhuma conta neste filtro
                      </p>
                      <p className="mt-1 text-xs text-ink/55">
                        Quando alguém criar uma conta com usuário e senha, ela aparecerá aqui
                        para sua aprovação.
                      </p>
                    </div>
                  ) : (
                    <div className="mt-5 divide-y divide-slate-100">
                      {filteredUsers.map((account) => {
                        const isProtected = account.role === "super_admin";
                        const isBusy = busyUserId === account.id;

                        return (
                          <div
                            key={account.id}
                            className="flex flex-col gap-4 py-4 sm:flex-row sm:items-center sm:justify-between"
                          >
                            <div className="flex items-center gap-3.5">
                              <span
                                className={`grid h-10 w-10 shrink-0 place-items-center rounded-full text-xs font-bold ${
                                  isProtected
                                    ? "bg-brand-500 text-white"
                                    : account.status === "pending"
                                    ? "bg-amber-100 text-amber-800"
                                    : account.status === "approved"
                                    ? "bg-emerald-100 text-emerald-800"
                                    : "bg-rose-100 text-rose-800"
                                }`}
                              >
                                {getInitials(account.username)}
                              </span>

                              <div>
                                <div className="flex flex-wrap items-center gap-2">
                                  <strong className="text-sm font-semibold text-ink">
                                    {account.username}
                                  </strong>

                                  {isProtected ? (
                                    <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[11px] font-semibold text-brand-700">
                                      Admin Principal
                                    </span>
                                  ) : account.status === "pending" ? (
                                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-800">
                                      Aguardando aprovação
                                    </span>
                                  ) : account.status === "approved" ? (
                                    <span className="rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700">
                                      Acesso liberado
                                    </span>
                                  ) : (
                                    <span className="rounded-full border border-rose-200 bg-rose-50 px-2.5 py-0.5 text-[11px] font-semibold text-rose-700">
                                      Bloqueado
                                    </span>
                                  )}
                                </div>

                                <p className="mt-1 text-xs text-ink/50">
                                  Criado em {formatDateTime(account.createdAt)}
                                  {account.lastLoginAt
                                    ? ` · Último acesso: ${formatDateTime(account.lastLoginAt)}`
                                    : " · Ainda não entrou"}
                                </p>
                              </div>
                            </div>

                            <div className="flex flex-wrap items-center gap-2">
                              {isProtected ? (
                                <span className="text-xs font-medium text-ink/45">
                                  Conta principal protegida
                                </span>
                              ) : (
                                <>
                                  {account.status !== "approved" && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleUserStatus(account, "approved")}
                                      className="h-9 rounded-full bg-brand-500 px-4 text-xs font-semibold text-white shadow-[0_8px_18px_-10px_rgba(0,170,255,0.9)] transition hover:bg-brand-600 disabled:opacity-50"
                                    >
                                      Aprovar acesso
                                    </button>
                                  )}

                                  {account.status !== "blocked" && (
                                    <button
                                      type="button"
                                      disabled={isBusy}
                                      onClick={() => handleUserStatus(account, "blocked")}
                                      className="h-9 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-ink/75 transition hover:border-amber-300 hover:bg-amber-50 hover:text-amber-800 disabled:opacity-50"
                                    >
                                      {account.status === "pending"
                                        ? "Recusar"
                                        : "Bloquear"}
                                    </button>
                                  )}

                                  <button
                                    type="button"
                                    disabled={isBusy}
                                    onClick={() => handleDeleteUser(account)}
                                    className="h-9 rounded-full border border-slate-200 bg-white px-3.5 text-xs font-semibold text-rose-600 transition hover:border-rose-200 hover:bg-rose-50 disabled:opacity-50"
                                  >
                                    Excluir
                                  </button>
                                </>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </article>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Toast Notification */}
      <div
        role="status"
        aria-live="polite"
        className={`fixed bottom-5 right-5 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-slate-200 bg-ink px-4 py-3 text-xs font-medium text-white shadow-xl transition-all duration-200 ${
          toastMessage
            ? "translate-y-0 opacity-100"
            : "pointer-events-none translate-y-6 opacity-0"
        }`}
      >
        <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-brand-500 text-[11px] font-bold text-white">
          ✓
        </span>
        <span>{toastMessage}</span>
      </div>
    </div>
  );
}
