import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  deleteAdminUser,
  listAdminUsers,
  logoutAdmin,
  saveMonthlyGoal,
  updateAdminUserStatus,
} from "./adminClient";
import {
  CREATORS_LIST,
  exportTransactionsCsv,
  formatBrl,
  formatBrlDecimal,
  formatCompactBrl,
  formatInt,
  formatPercent,
  getRevenueSummary,
  PERIOD_DATA,
  PLATFORM_INFO,
  TRACKING_SITES,
  TRACKING_VISITORS,
  TRANSACTIONS_LIST,
  VIEW_COPY,
} from "./dashboardData";
import type {
  AccountStatus,
  AdminUser,
  DashboardViewKey,
  PeriodKey,
  PlatformKey,
  StorageMode,
} from "./types";

interface AdminDashboardViewProps {
  user: AdminUser;
  initialGoal: number;
  storageMode: StorageMode;
  onLoggedOut: () => void;
}

function readStoredPeriod(): PeriodKey {
  try {
    const raw = localStorage.getItem("mepriv-period") as PeriodKey | null;
    if (raw && raw in PERIOD_DATA) return raw;
  } catch {}
  return "30d";
}

function getInitials(name: string): string {
  const cleaned = name.split("@")[0].replace(/[._-]+/g, " ").trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) {
    return `${parts[0][0]}${parts[1][0]}`.toUpperCase();
  }
  return cleaned.slice(0, 2).toUpperCase() || "MP";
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

function currentTimeShort(): string {
  return new Date().toLocaleTimeString("pt-BR", {
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function AdminDashboardView({
  user,
  initialGoal,
  storageMode,
  onLoggedOut,
}: AdminDashboardViewProps) {
  const isSuperAdmin = user.role === "super_admin";

  const [view, setView] = useState<DashboardViewKey>("overview");
  const [period, setPeriodState] = useState<PeriodKey>(readStoredPeriod);
  const [platform, setPlatformState] = useState<PlatformKey>("all");
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [lastUpdate, setLastUpdate] = useState(() => `Atualizado hoje, ${currentTimeShort()}`);

  // Goal state
  const [goal, setGoal] = useState<number>(initialGoal >= 50000 ? initialGoal : 260000);
  const [goalInput, setGoalInput] = useState<string>(
    String(initialGoal >= 50000 ? initialGoal : 260000)
  );
  const [savingGoal, setSavingGoal] = useState(false);

  // Chart hover state
  const [hoveredPointIdx, setHoveredPointIdx] = useState<number | null>(null);

  // Tracking view filters
  const [trackingSite, setTrackingSite] = useState("all");
  const [trackingDays, setTrackingDays] = useState<1 | 7 | 30>(7);
  const [trackingCountry, setTrackingCountry] = useState("");

  // User approvals state (for principal admin)
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [userFilter, setUserFilter] = useState<"all" | AccountStatus>("all");
  const [userSearch, setUserSearch] = useState("");
  const [busyUserId, setBusyUserId] = useState<string | null>(null);

  // Toast state
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    if (toastTimerRef.current) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToastMessage(null);
    }, 2800);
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

  const summary = useMemo(() => getRevenueSummary(period, platform), [period, platform]);
  const totalPeriodGross = PERIOD_DATA[period].gross;
  const goalPercent = Math.min(100, Math.round((totalPeriodGross / goal) * 100));
  const goalRemaining = Math.max(0, goal - totalPeriodGross);
  const projectedPace = Math.round(totalPeriodGross * 1.445);

  // Chart coordinates matching privame reference
  const chartGeometry = useMemo(() => {
    const values = summary.values;
    const min = Math.min(...values) * 0.78;
    const max = Math.max(...values) * 1.08;
    const width = 680;
    const startX = 20;
    const baseY = 225;
    const chartHeight = 185;
    const points = values.map((val, idx) => ({
      val,
      label: summary.labels[idx] || "",
      x: startX + (idx * width) / Math.max(1, values.length - 1),
      y: baseY - ((val - min) / Math.max(1, max - min)) * chartHeight,
    }));
    const line = points
      .map((pt, idx) => `${idx === 0 ? "M" : "L"} ${pt.x.toFixed(1)} ${pt.y.toFixed(1)}`)
      .join(" ");
    const lastPt = points[points.length - 1];
    const firstPt = points[0];
    const area = `${line} L ${lastPt.x.toFixed(1)} ${baseY} L ${firstPt.x.toFixed(1)} ${baseY} Z`;
    return { points, line, area };
  }, [summary]);

  // Filtered transactions
  const visibleTransactions = useMemo(
    () =>
      TRANSACTIONS_LIST.filter(
        (tx) => platform === "all" || tx.platform === platform
      ),
    [platform]
  );

  // Scaled creators ranking
  const visibleCreators = useMemo(() => {
    const periodMultiplier = PERIOD_DATA[period].gross / PERIOD_DATA["30d"].gross;
    const platformFactor = PLATFORM_INFO[platform].share;
    return CREATORS_LIST.map((creator) => ({
      ...creator,
      scaledRevenue: Math.round(
        creator.baseRevenue30d *
          periodMultiplier *
          (platform === "all" ? 1 : creator.mainPlatform === platform ? 0.72 : platformFactor)
      ),
    }));
  }, [period, platform]);

  // Tracking data calculation
  const trackingData = useMemo(() => {
    const dayScale = trackingDays === 1 ? 0.22 : trackingDays === 7 ? 1 : 3.4;
    const siteScale = trackingSite === "all" ? 1 : trackingSite === "biancay" ? 0.58 : 0.42;
    const factor = dayScale * siteScale;

    const countryMap = new Map<
      string,
      { code: string; name: string; visitors: number; clicks: number }
    >();

    for (const row of TRACKING_VISITORS) {
      const prev = countryMap.get(row.countryCode) || {
        code: row.countryCode,
        name: row.countryName,
        visitors: 0,
        clicks: 0,
      };
      prev.visitors += Math.max(1, Math.round(row.views * 18 * factor));
      prev.clicks += Math.max(0, Math.round(row.clicks * 14 * factor));
      countryMap.set(row.countryCode, prev);
    }

    const countries = Array.from(countryMap.values()).sort(
      (a, b) => b.visitors - a.visitors
    );

    const filteredVisitors = TRACKING_VISITORS.filter(
      (v) => !trackingCountry || v.countryCode === trackingCountry
    );

    const totalVisitors = countries
      .filter((c) => !trackingCountry || c.code === trackingCountry)
      .reduce((acc, c) => acc + c.visitors, 0);
    const totalViews = Math.round(totalVisitors * 1.42);
    const totalClicks = countries
      .filter((c) => !trackingCountry || c.code === trackingCountry)
      .reduce((acc, c) => acc + c.clicks, 0);
    const conversion =
      totalVisitors > 0 ? Math.min(100, (totalClicks / totalVisitors) * 100) : 0;

    return {
      countries,
      visitors: filteredVisitors,
      totalVisitors,
      totalViews,
      totalClicks,
      conversion,
    };
  }, [trackingSite, trackingDays, trackingCountry]);

  // Filtered admin users list
  const filteredUsers = useMemo(() => {
    const query = userSearch.trim().toLowerCase();
    return users.filter((u) => {
      if (userFilter !== "all" && u.status !== userFilter) return false;
      if (query && !u.username.toLowerCase().includes(query)) return false;
      return true;
    });
  }, [users, userFilter, userSearch]);

  function selectView(nextView: DashboardViewKey) {
    setView(nextView);
    setSidebarOpen(false);
    window.scrollTo({ top: 0, behavior: "smooth" });
    if (nextView === "approvals") {
      refreshUsers();
    }
  }

  function handlePeriodChange(nextPeriod: PeriodKey) {
    setPeriodState(nextPeriod);
    try {
      localStorage.setItem("mepriv-period", nextPeriod);
    } catch {}
    showToast("Período atualizado no painel.");
  }

  function handlePlatformChange(nextPlatform: PlatformKey) {
    setPlatformState(nextPlatform);
    showToast(`Filtro aplicado: ${PLATFORM_INFO[nextPlatform].label}.`);
  }

  function handleRefresh() {
    setLastUpdate(`Atualizado hoje, ${currentTimeShort()}`);
    if (isSuperAdmin) {
      refreshUsers();
    }
    showToast("Painel atualizado com sucesso.");
  }

  async function handleSaveGoal() {
    setSavingGoal(true);
    try {
      const updated = await saveMonthlyGoal(Number(goalInput));
      setGoal(updated);
      setGoalInput(String(updated));
      showToast("Meta mensal salva com sucesso.");
    } catch (err) {
      if (err instanceof Error) showToast(err.message);
    } finally {
      setSavingGoal(false);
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

  const showOperationalFilters =
    view !== "approvals" && view !== "tracking";

  const donutStyle = useMemo(() => {
    if (platform === "all") {
      return {
        background:
          "conic-gradient(#00AAFF 0 48%, #17212D 48% 83%, #67C8FF 83% 100%)",
      };
    }
    const singleColor = PLATFORM_INFO[platform].color;
    return {
      background: `conic-gradient(${singleColor} 0 100%)`,
    };
  }, [platform]);

  const showOverview = view === "overview";
  const showPlatformsSection = view === "overview" || view === "platforms";
  const showCreatorsSection = view === "overview" || view === "creators";
  const showGoalsSection = view === "overview" || view === "goals";
  const showReportsSection = view === "reports";
  const showTrackingSection = view === "tracking";
  const showApprovalsSection = view === "approvals" && isSuperAdmin;

  return (
    <div className="min-h-screen bg-[#F5F8FC] text-ink">
      {/* Mobile Sidebar Backdrop */}
      {sidebarOpen && (
        <button
          type="button"
          aria-label="Fechar menu lateral"
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 z-40 bg-ink/45 backdrop-blur-[2px] lg:hidden"
        />
      )}

      <div className="mx-auto grid min-h-screen w-full lg:grid-cols-[264px_minmax(0,1fr)]">
        {/* Sidebar */}
        <aside
          aria-label="Menu do painel administrativo"
          className={`fixed inset-y-0 left-0 z-50 flex w-[272px] flex-col border-r border-slate-200/80 bg-white px-4 py-6 transition-transform duration-200 lg:sticky lg:top-0 lg:h-screen lg:w-auto lg:translate-x-0 ${
            sidebarOpen ? "translate-x-0 shadow-2xl" : "-translate-x-full"
          }`}
        >
          <div className="flex items-center justify-between px-2">
            <a
              href="/admin"
              onClick={(e) => {
                e.preventDefault();
                selectView("overview");
              }}
              className="inline-flex items-center gap-2.5"
            >
              <img
                src="/brand/logo-mepriv.png"
                alt="mepriv"
                className="h-9 w-auto"
              />
              <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700">
                Admin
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

          <p className="mt-7 px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40">
            Painel
          </p>

          <nav className="mt-2 flex flex-col gap-1" aria-label="Seções do painel">
            {(
              [
                {
                  key: "overview",
                  label: "Visão geral",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <rect x="3" y="3" width="7" height="7" rx="1.5" />
                      <rect x="14" y="3" width="7" height="7" rx="1.5" />
                      <rect x="3" y="14" width="7" height="7" rx="1.5" />
                      <rect x="14" y="14" width="7" height="7" rx="1.5" />
                    </svg>
                  ),
                },
                {
                  key: "platforms",
                  label: "Plataformas",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <path d="M4 19V9M10 19V5M16 19v-7M22 19V3" />
                    </svg>
                  ),
                },
                {
                  key: "creators",
                  label: "Criadoras",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                      <circle cx="9" cy="7" r="4" />
                      <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" />
                    </svg>
                  ),
                },
                {
                  key: "reports",
                  label: "Relatórios",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z" />
                      <path d="M14 2v6h6M8 13h8M8 17h8M8 9h2" />
                    </svg>
                  ),
                },
                {
                  key: "goals",
                  label: "Metas",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8">
                      <circle cx="12" cy="12" r="9" />
                      <circle cx="12" cy="12" r="5" />
                      <circle cx="12" cy="12" r="1" />
                    </svg>
                  ),
                },
                {
                  key: "tracking",
                  label: "Leads e localização",
                  icon: (
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                      <circle cx="12" cy="10" r="3" />
                      <path d="M12 2a8 8 0 0 0-8 8c0 5.4 8 12 8 12s8-6.6 8-12a8 8 0 0 0-8-8Z" />
                    </svg>
                  ),
                },
              ] as const
            ).map((item) => {
              const active = view === item.key;
              return (
                <button
                  key={item.key}
                  id={`nav-${item.key}`}
                  type="button"
                  onClick={() => selectView(item.key)}
                  className={`flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                    active
                      ? "bg-brand-50 font-semibold text-brand-700"
                      : "text-ink/70 hover:bg-slate-100/80 hover:text-ink"
                  }`}
                >
                  <span className={active ? "text-brand-600" : "text-ink/45"}>
                    {item.icon}
                  </span>
                  <span>{item.label}</span>
                </button>
              );
            })}

            {isSuperAdmin && (
              <button
                id="nav-approvals"
                type="button"
                onClick={() => selectView("approvals")}
                className={`mt-1 flex items-center justify-between rounded-2xl px-3.5 py-2.5 text-left text-sm font-medium transition ${
                  view === "approvals"
                    ? "bg-brand-50 font-semibold text-brand-700"
                    : "text-ink/70 hover:bg-slate-100/80 hover:text-ink"
                }`}
              >
                <span className="flex items-center gap-3">
                  <span className={view === "approvals" ? "text-brand-600" : "text-ink/45"}>
                    <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M12 3 4.5 6v5.2c0 5 3.2 8.5 7.5 10.8 4.3-2.3 7.5-5.8 7.5-10.8V6L12 3Z" />
                      <path d="m9 12 2 2 4-4" />
                    </svg>
                  </span>
                  <span>Aprovações</span>
                </span>

                {pendingUsersCount > 0 && (
                  <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-white">
                    {pendingUsersCount}
                  </span>
                )}
              </button>
            )}
          </nav>

          <div className="mt-auto pt-6">
            <p className="px-3 text-[11px] font-bold uppercase tracking-[0.14em] text-ink/40">
              Conta
            </p>

            <a
              href="/"
              className="mt-2 flex items-center gap-3 rounded-2xl px-3.5 py-2.5 text-sm font-medium text-ink/70 transition hover:bg-slate-100/80 hover:text-ink"
            >
              <svg viewBox="0 0 24 24" className="h-[18px] w-[18px] text-ink/45" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <path d="M19 12H5M12 19l-7-7 7-7" />
              </svg>
              Ver site inicial
            </a>

            <div className="mt-3 rounded-2xl border border-slate-200/85 bg-mist/45 p-3">
              <div className="flex items-center gap-2.5">
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-500 text-xs font-bold text-white">
                  {getInitials(user.username)}
                </span>
                <div className="min-w-0 flex-1">
                  <p className="truncate text-xs font-semibold text-ink" title={user.username}>
                    {user.username}
                  </p>
                  <p className="text-[11px] text-ink/55">
                    {isSuperAdmin ? "Admin principal" : "Acesso autorizado"}
                  </p>
                </div>
              </div>

              <button
                id="logout-button"
                type="button"
                onClick={handleLogout}
                className="mt-3 flex h-9 w-full items-center justify-center gap-1.5 rounded-xl border border-slate-200 bg-white text-xs font-semibold text-ink/75 transition hover:border-rose-200 hover:bg-rose-50 hover:text-rose-600"
              >
                Sair da conta
              </button>
            </div>
          </div>
        </aside>

        {/* Main Content */}
        <main className="min-w-0 px-4 py-6 sm:px-7 lg:px-10 lg:py-8">
          <div className="mx-auto w-full max-w-[1200px]">
            {/* Topbar */}
            <header className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="eyebrow">
                    <span className="h-px w-5 bg-brand-500" />
                    mepriv admin
                  </span>
                  {storageMode === "browser_fallback" && (
                    <span className="rounded-full border border-amber-200 bg-amber-50 px-2.5 py-0.5 text-[10px] font-semibold text-amber-800">
                      Modo demonstração local
                    </span>
                  )}
                </div>
                <h1 className="mt-1.5 font-display text-2xl font-bold tracking-[-0.02em] text-ink sm:text-[30px]">
                  {VIEW_COPY[view].title}
                </h1>
                <p className="mt-1 text-sm text-ink/60">{VIEW_COPY[view].subtitle}</p>
              </div>

              <div className="flex flex-wrap items-center gap-2.5">
                {showOperationalFilters && (
                  <label className="inline-flex items-center">
                    <span className="sr-only">Selecionar período</span>
                    <select
                      id="period-select"
                      value={period}
                      onChange={(e) => handlePeriodChange(e.target.value as PeriodKey)}
                      className="h-10 rounded-full border border-slate-200 bg-white px-4 text-xs font-semibold text-ink outline-none transition hover:border-brand-300 focus:border-brand-500"
                    >
                      <option value="7d">Últimos 7 dias</option>
                      <option value="30d">Últimos 30 dias</option>
                      <option value="90d">Últimos 90 dias</option>
                      <option value="year">Este ano</option>
                    </select>
                  </label>
                )}

                <button
                  id="refresh-dashboard"
                  type="button"
                  onClick={handleRefresh}
                  className="inline-flex h-10 items-center gap-2 rounded-full bg-brand-500 px-4 text-xs font-semibold text-white shadow-[0_10px_24px_-12px_rgba(0,170,255,0.9)] transition hover:bg-brand-600"
                >
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M20 11a8.1 8.1 0 0 0-15.5-2M4 4v5h5M4 13a8.1 8.1 0 0 0 15.5 2M20 20v-5h-5" />
                  </svg>
                  <span className="hidden sm:inline">Atualizar</span>
                </button>

                <button
                  id="mobile-sidebar-toggle"
                  type="button"
                  aria-label="Abrir menu"
                  aria-expanded={sidebarOpen}
                  onClick={() => setSidebarOpen(true)}
                  className="grid h-10 w-10 place-items-center rounded-full border border-slate-200 bg-white text-ink lg:hidden"
                >
                  <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
                    <path d="M4 6h16M4 12h16M4 18h16" />
                  </svg>
                </button>
              </div>
            </header>

            {/* Pending Approval Callout for Principal Admin */}
            {isSuperAdmin && pendingUsersCount > 0 && view !== "approvals" && (
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-amber-200 bg-amber-50/90 px-4 py-3 text-xs text-amber-950">
                <div className="flex items-center gap-2.5">
                  <span className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-amber-500 text-[11px] font-bold text-white">
                    {pendingUsersCount}
                  </span>
                  <span>
                    {pendingUsersCount === 1
                      ? "Existe 1 nova conta aguardando sua aprovação para entrar no painel."
                      : `Existem ${pendingUsersCount} novas contas aguardando sua aprovação para entrar no painel.`}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => selectView("approvals")}
                  className="rounded-full bg-amber-600 px-3.5 py-1.5 text-xs font-semibold text-white transition hover:bg-amber-700"
                >
                  Revisar solicitações →
                </button>
              </div>
            )}

            {/* Platform Filter Chips */}
            {showOperationalFilters && (
              <div className="mt-6 flex flex-wrap items-center justify-between gap-3">
                <div
                  role="group"
                  aria-label="Filtrar por plataforma"
                  className="flex flex-wrap items-center gap-2"
                >
                  {(["all", "onlyfans", "privacy", "telegram"] as PlatformKey[]).map(
                    (key) => {
                      const active = platform === key;
                      return (
                        <button
                          key={key}
                          id={`filter-platform-${key}`}
                          type="button"
                          onClick={() => handlePlatformChange(key)}
                          className={`h-9 rounded-full border px-4 text-xs font-semibold transition ${
                            active
                              ? "border-brand-500 bg-brand-500 text-white shadow-[0_8px_18px_-10px_rgba(0,170,255,0.9)]"
                              : "border-slate-200 bg-white text-ink/70 hover:border-brand-200 hover:text-brand-600"
                          }`}
                        >
                          {PLATFORM_INFO[key].label}
                        </button>
                      );
                    }
                  )}
                </div>

                <span className="text-xs font-medium text-ink/50">{lastUpdate}</span>
              </div>
            )}

            {/* ================================================================= */}
            {/* KPI CARDS (Overview) */}
            {/* ================================================================= */}
            {showOverview && (
              <section aria-label="Indicadores principais" className="mt-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink/60">
                      Faturamento bruto
                    </span>
                    <span className="grid h-9 w-9 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                        <path d="M12 2v20M17 5H9.5a3.5 3.5 0 0 0 0 7H14a3.5 3.5 0 0 1 0 7H6" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-4 font-display text-[28px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                    {formatBrl(summary.gross)}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-emerald-600">
                    ↗ {formatPercent(summary.trend)}{" "}
                    <span className="font-normal text-ink/50">vs. período anterior</span>
                  </p>
                </article>

                <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink/60">Receita líquida</span>
                    <span className="grid h-9 w-9 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M3 3v18h18M7 16l4-5 3 3 5-7" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-4 font-display text-[28px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                    {formatBrl(summary.net)}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-emerald-600">
                    ↗ {formatPercent(Math.max(0, summary.trend - 1.5))}{" "}
                    <span className="font-normal text-ink/50">após taxas</span>
                  </p>
                </article>

                <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink/60">Assinaturas</span>
                    <span className="grid h-9 w-9 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                        <path d="M16 21v-2a4 4 0 0 0-4-4H5a4 4 0 0 0-4 4v2" />
                        <circle cx="8.5" cy="7" r="4" />
                        <path d="M20 8v6M23 11h-6" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-4 font-display text-[28px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                    {formatInt(summary.subscriptions)}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-emerald-600">
                    ↗ {formatPercent(Math.max(0, summary.trend - 5.8))}{" "}
                    <span className="font-normal text-ink/50">novas e renovadas</span>
                  </p>
                </article>

                <article className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-ink/60">Ticket médio</span>
                    <span className="grid h-9 w-9 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                      <svg viewBox="0 0 24 24" className="h-[18px] w-[18px]" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round">
                        <circle cx="12" cy="12" r="9" />
                        <path d="M8 12h8M12 8v8" />
                      </svg>
                    </span>
                  </div>
                  <p className="mt-4 font-display text-[28px] font-bold tracking-[-0.03em] text-ink tabular-nums">
                    {formatBrlDecimal(summary.ticket)}
                  </p>
                  <p className="mt-2 text-xs font-semibold text-emerald-600">
                    ↗ {formatPercent(Math.max(0, summary.trend / 3.5))}{" "}
                    <span className="font-normal text-ink/50">por assinatura</span>
                  </p>
                </article>
              </section>
            )}

            {/* ================================================================= */}
            {/* REVENUE CHART + CHANNEL DONUT + PLATFORM CARDS */}
            {/* ================================================================= */}
            {showPlatformsSection && (
              <section className="mt-6">
                <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,0.85fr)]">
                  {/* Revenue Evolution SVG Chart */}
                  <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                          Evolução do faturamento
                        </h2>
                        <p className="text-xs text-ink/55">
                          {platform === "all"
                            ? "Receita consolidada no período"
                            : `Receita de ${summary.platformLabel} no período`}
                        </p>
                      </div>

                      {hoveredPointIdx !== null && chartGeometry.points[hoveredPointIdx] ? (
                        <div className="rounded-full border border-brand-200 bg-brand-50 px-3.5 py-1 text-xs font-semibold text-brand-700 tabular-nums">
                          {chartGeometry.points[hoveredPointIdx].label}:{" "}
                          {formatBrl(chartGeometry.points[hoveredPointIdx].val)}
                        </div>
                      ) : (
                        <span className="rounded-full bg-mist px-3 py-1 text-[11px] font-semibold text-ink/60">
                          {PERIOD_DATA[period].label}
                        </span>
                      )}
                    </div>

                    <div className="mt-4">
                      <svg
                        viewBox="0 0 720 250"
                        preserveAspectRatio="none"
                        role="img"
                        aria-label="Gráfico de evolução do faturamento"
                        className="h-56 w-full overflow-visible sm:h-64"
                        onMouseLeave={() => setHoveredPointIdx(null)}
                      >
                        <defs>
                          <linearGradient id="meprivAreaFill" x1="0" y1="0" x2="0" y2="1">
                            <stop offset="0" stopColor="#00AAFF" stopOpacity="0.24" />
                            <stop offset="1" stopColor="#00AAFF" stopOpacity="0" />
                          </linearGradient>
                        </defs>
                        <path
                          d="M20 35H700M20 98H700M20 161H700M20 225H700"
                          stroke="#E8EFF7"
                          strokeWidth="1"
                          fill="none"
                        />
                        <path d={chartGeometry.area} fill="url(#meprivAreaFill)" />
                        <path
                          d={chartGeometry.line}
                          fill="none"
                          stroke="#00AAFF"
                          strokeWidth="3"
                          strokeLinecap="round"
                          strokeLinejoin="round"
                        />
                        {chartGeometry.points.map((pt, idx) => {
                          const isHovered = hoveredPointIdx === idx;
                          return (
                            <g key={pt.label}>
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={isHovered ? 7 : 5}
                                fill="#FFFFFF"
                                stroke="#00AAFF"
                                strokeWidth={isHovered ? 3.5 : 2.6}
                                className="transition-all"
                              />
                              <circle
                                cx={pt.x}
                                cy={pt.y}
                                r={22}
                                fill="transparent"
                                className="cursor-pointer"
                                onMouseEnter={() => setHoveredPointIdx(idx)}
                              />
                            </g>
                          );
                        })}
                      </svg>

                      <div className="mt-2 flex justify-between px-1 text-[11px] font-medium text-ink/45">
                        {summary.labels.map((label) => (
                          <span key={label}>{label}</span>
                        ))}
                      </div>
                    </div>
                  </article>

                  {/* Channel Share Donut */}
                  <article className="flex flex-col justify-between rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                    <div>
                      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                        Receita por canal
                      </h2>
                      <p className="text-xs text-ink/55">Participação no total bruto</p>
                    </div>

                    <div className="my-6 grid place-items-center">
                      <div
                        style={donutStyle}
                        className="relative grid h-44 w-44 place-items-center rounded-full transition-all"
                      >
                        <div className="grid h-32 w-32 place-items-center rounded-full bg-white text-center shadow-inner">
                          <div>
                            <strong className="block font-display text-xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                              {formatCompactBrl(summary.gross)}
                            </strong>
                            <span className="text-[11px] font-medium text-ink/50">
                              Total bruto
                            </span>
                          </div>
                        </div>
                      </div>
                    </div>

                    <div className="space-y-2.5 border-t border-slate-100 pt-4 text-xs">
                      {(["onlyfans", "privacy", "telegram"] as const).map((key) => {
                        const info = PLATFORM_INFO[key];
                        const shareText =
                          platform === "all"
                            ? `${Math.round(info.share * 100)}%`
                            : platform === key
                            ? "100%"
                            : "0%";
                        return (
                          <div key={key} className="flex items-center justify-between">
                            <span className="flex items-center gap-2.5 text-ink/75">
                              <span
                                className="h-2.5 w-2.5 rounded-full"
                                style={{ backgroundColor: info.color }}
                              />
                              {info.label}
                            </span>
                            <strong className="font-semibold text-ink tabular-nums">
                              {shareText}
                            </strong>
                          </div>
                        );
                      })}
                    </div>
                  </article>
                </div>

                {/* Platform Performance Cards */}
                <div className="mt-7">
                  <div className="mb-3.5">
                    <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                      Desempenho por plataforma
                    </h2>
                    <p className="text-xs text-ink/55">
                      Faturamento, crescimento e avanço da meta mensal por canal.
                    </p>
                  </div>

                  <div className="grid gap-4 md:grid-cols-3">
                    {(["onlyfans", "privacy", "telegram"] as const)
                      .filter((key) => platform === "all" || platform === key)
                      .map((key) => {
                        const info = PLATFORM_INFO[key];
                        const platformGross = Math.round(totalPeriodGross * info.share);
                        return (
                          <article
                            key={key}
                            className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]"
                          >
                            <div className="flex items-center justify-between">
                              <div className="flex items-center gap-2.5">
                                <span
                                  className="grid h-9 w-9 place-items-center rounded-xl text-xs font-bold text-white"
                                  style={{ backgroundColor: info.color }}
                                >
                                  {info.shortCode}
                                </span>
                                <strong className="text-sm font-semibold text-ink">
                                  {info.label}
                                </strong>
                              </div>
                              <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                ↗ {info.trendLabel}
                              </span>
                            </div>

                            <p className="mt-5 font-display text-2xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                              {formatBrl(platformGross)}
                            </p>
                            <span className="mt-0.5 block text-xs text-ink/55">
                              {info.activeMetaText}
                            </span>

                            <div className="mt-4 h-2 overflow-hidden rounded-full bg-mist">
                              <div
                                className="h-full rounded-full bg-gradient-to-r from-brand-500 to-brand-400"
                                style={{ width: `${info.metaProgress}%` }}
                              />
                            </div>
                            <div className="mt-2 flex items-center justify-between text-[11px] text-ink/55">
                              <span>Meta {formatCompactBrl(info.monthlyGoal)}</span>
                              <strong className="font-semibold text-ink">
                                {info.metaProgress}%
                              </strong>
                            </div>
                          </article>
                        );
                      })}
                  </div>
                </div>
              </section>
            )}

            {/* ================================================================= */}
            {/* LOWER GRID: CREATORS RANKING & MONTHLY GOAL */}
            {/* ================================================================= */}
            {(showCreatorsSection || showGoalsSection) && (
              <div
                className={`mt-6 grid gap-4 ${
                  showCreatorsSection && showGoalsSection
                    ? "xl:grid-cols-[minmax(0,1.15fr)_minmax(0,0.85fr)]"
                    : "grid-cols-1"
                }`}
              >
                {showCreatorsSection && (
                  <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                    <div className="flex items-center justify-between gap-4">
                      <div>
                        <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                          Desempenho das criadoras
                        </h2>
                        <p className="text-xs text-ink/55">
                          Ranking por receita gerada no período selecionado
                        </p>
                      </div>
                      <span className="rounded-full bg-mist px-3 py-1 text-xs font-semibold text-ink/65">
                        {visibleCreators.length} perfis ativos
                      </span>
                    </div>

                    <div className="mt-4 overflow-x-auto">
                      <table className="w-full border-collapse text-left text-sm">
                        <thead>
                          <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-[0.08em] text-ink/45">
                            <th className="py-3 pr-3">#</th>
                            <th className="px-3 py-3">Criadora</th>
                            {view === "creators" && (
                              <th className="px-3 py-3">Canal principal</th>
                            )}
                            {view === "creators" && (
                              <th className="px-3 py-3">Assinantes</th>
                            )}
                            <th className="px-3 py-3">Receita</th>
                            <th className="py-3 pl-3 text-right">Crescimento</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100">
                          {visibleCreators.map((creator) => (
                            <tr key={creator.rank} className="hover:bg-mist/30">
                              <td className="py-3.5 pr-3 text-xs font-bold text-brand-600">
                                {creator.rank}
                              </td>
                              <td className="px-3 py-3.5">
                                <div className="flex items-center gap-3">
                                  <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-brand-50 text-xs font-bold text-brand-700">
                                    {creator.initials}
                                  </span>
                                  <div>
                                    <strong className="block text-sm font-semibold text-ink">
                                      {creator.name}
                                    </strong>
                                    <span className="text-xs text-ink/50">
                                      {creator.handle}
                                    </span>
                                  </div>
                                </div>
                              </td>
                              {view === "creators" && (
                                <td className="px-3 py-3.5 text-xs font-medium text-ink/70">
                                  {PLATFORM_INFO[creator.mainPlatform].label}
                                </td>
                              )}
                              {view === "creators" && (
                                <td className="px-3 py-3.5 text-xs font-medium text-ink/70 tabular-nums">
                                  {formatInt(creator.subscribers)}
                                </td>
                              )}
                              <td className="px-3 py-3.5 font-semibold text-ink tabular-nums">
                                {formatBrl(creator.scaledRevenue)}
                              </td>
                              <td className="py-3.5 pl-3 text-right">
                                <span className="inline-flex rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700">
                                  ↗ {creator.growth}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </section>
                )}

                {showGoalsSection && (
                  <section className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                    <div>
                      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                        Meta mensal
                      </h2>
                      <p className="text-xs text-ink/55">
                        Progresso consolidado da agência
                      </p>
                    </div>

                    <p className="mt-5 font-display text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                      {formatBrl(totalPeriodGross)}{" "}
                      <span className="font-sans text-sm font-normal text-ink/55">
                        de <strong className="font-semibold text-ink">{formatBrl(goal)}</strong>
                      </span>
                    </p>

                    <div className="mt-5 flex flex-col items-center gap-6 sm:flex-row">
                      <div
                        style={{
                          background: `conic-gradient(#00AAFF ${goalPercent}%, #E5EEF8 0)`,
                        }}
                        className="relative grid h-32 w-32 shrink-0 place-items-center rounded-full"
                      >
                        <div className="grid h-24 w-24 place-items-center rounded-full bg-white">
                          <strong className="font-display text-2xl font-bold text-ink tabular-nums">
                            {goalPercent}%
                          </strong>
                        </div>
                      </div>

                      <div className="space-y-2 text-center text-sm text-ink/70 sm:text-left">
                        <p>
                          Faltam{" "}
                          <strong className="font-semibold text-ink tabular-nums">
                            {formatBrl(goalRemaining)}
                          </strong>{" "}
                          para atingir a meta definida.
                        </p>
                        <p>
                          Ritmo projetado:{" "}
                          <strong className="font-semibold text-brand-600 tabular-nums">
                            {formatCompactBrl(projectedPace)}
                          </strong>
                          .
                        </p>
                      </div>
                    </div>

                    <div className="mt-6 flex flex-col gap-2.5 sm:flex-row">
                      <label htmlFor="goal-input" className="sr-only">
                        Nova meta mensal em reais
                      </label>
                      <input
                        id="goal-input"
                        type="number"
                        min={50000}
                        step={1000}
                        value={goalInput}
                        onChange={(e) => setGoalInput(e.target.value)}
                        className="h-11 min-w-0 flex-1 rounded-full border border-slate-200 bg-mist/40 px-4 text-sm font-medium text-ink tabular-nums outline-none transition focus:border-brand-500 focus:bg-white"
                      />
                      <button
                        id="save-goal-button"
                        type="button"
                        disabled={savingGoal}
                        onClick={handleSaveGoal}
                        className="h-11 rounded-full bg-ink px-6 text-xs font-semibold text-white transition hover:bg-ink/85 disabled:opacity-60"
                      >
                        {savingGoal ? "Salvando…" : "Salvar meta"}
                      </button>
                    </div>
                  </section>
                )}
              </div>
            )}

            {/* ================================================================= */}
            {/* REPORTS VIEW */}
            {/* ================================================================= */}
            {showReportsSection && (
              <section className="mt-6 rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                      Receitas recentes
                    </h2>
                    <p className="text-xs text-ink/55">
                      Movimentações consolidadas por origem e canal
                    </p>
                  </div>

                  <button
                    id="export-csv-button"
                    type="button"
                    onClick={() => {
                      exportTransactionsCsv(visibleTransactions, period, platform);
                      showToast("Relatório CSV exportado.");
                    }}
                    className="inline-flex h-10 items-center gap-2 rounded-full border border-slate-200 bg-white px-5 text-xs font-semibold text-ink transition hover:border-brand-300 hover:text-brand-600"
                  >
                    Exportar CSV
                  </button>
                </div>

                <div className="mt-5 overflow-x-auto">
                  <table className="w-full border-collapse whitespace-nowrap text-left text-sm">
                    <thead>
                      <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-[0.08em] text-ink/45">
                        <th className="py-3 pr-4">Data</th>
                        <th className="px-4 py-3">Plataforma</th>
                        <th className="px-4 py-3">Origem</th>
                        <th className="px-4 py-3">Bruto</th>
                        <th className="px-4 py-3">Líquido</th>
                        <th className="py-3 pl-4 text-right">Status</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {visibleTransactions.map((tx) => (
                        <tr key={tx.id} className="hover:bg-mist/30">
                          <td className="py-3.5 pr-4 text-xs text-ink/65 tabular-nums">
                            {tx.date}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-ink">
                            {tx.platformLabel}
                          </td>
                          <td className="px-4 py-3.5 text-ink/70">{tx.origin}</td>
                          <td className="px-4 py-3.5 font-medium text-ink tabular-nums">
                            {formatBrl(tx.gross)}
                          </td>
                          <td className="px-4 py-3.5 font-semibold text-ink tabular-nums">
                            {formatBrl(tx.net)}
                          </td>
                          <td className="py-3.5 pl-4 text-right">
                            <span className="inline-flex rounded-full border border-emerald-200 bg-emerald-50 px-3 py-0.5 text-xs font-semibold text-emerald-700">
                              {tx.status}
                            </span>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}

            {/* ================================================================= */}
            {/* LEADS E LOCALIZAÇÃO VIEW */}
            {/* ================================================================= */}
            {showTrackingSection && (
              <section className="mt-6 space-y-5">
                <div className="flex flex-wrap items-end gap-3 rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <label className="flex min-w-[180px] flex-1 flex-col gap-1 text-xs font-semibold text-ink/65">
                    Página monitorada
                    <select
                      id="tracking-site-select"
                      value={trackingSite}
                      onChange={(e) => setTrackingSite(e.target.value)}
                      className="h-10 rounded-2xl border border-slate-200 bg-mist/40 px-3.5 text-xs font-semibold text-ink outline-none focus:border-brand-500 focus:bg-white"
                    >
                      {TRACKING_SITES.map((s) => (
                        <option key={s.slug} value={s.slug}>
                          {s.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-xs font-semibold text-ink/65">
                    Janela de tempo
                    <select
                      id="tracking-days-select"
                      value={trackingDays}
                      onChange={(e) =>
                        setTrackingDays(Number(e.target.value) as 1 | 7 | 30)
                      }
                      className="h-10 rounded-2xl border border-slate-200 bg-mist/40 px-3.5 text-xs font-semibold text-ink outline-none focus:border-brand-500 focus:bg-white"
                    >
                      <option value={1}>Últimas 24 horas</option>
                      <option value={7}>Últimos 7 dias</option>
                      <option value={30}>Últimos 30 dias</option>
                    </select>
                  </label>

                  <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-xs font-semibold text-ink/65">
                    País
                    <select
                      id="tracking-country-select"
                      value={trackingCountry}
                      onChange={(e) => setTrackingCountry(e.target.value)}
                      className="h-10 rounded-2xl border border-slate-200 bg-mist/40 px-3.5 text-xs font-semibold text-ink outline-none focus:border-brand-500 focus:bg-white"
                    >
                      <option value="">Todos os países</option>
                      {trackingData.countries.map((c) => (
                        <option key={c.code} value={c.code}>
                          {c.name}
                        </option>
                      ))}
                    </select>
                  </label>

                  {trackingCountry && (
                    <button
                      type="button"
                      onClick={() => setTrackingCountry("")}
                      className="h-10 rounded-full border border-slate-200 px-4 text-xs font-semibold text-ink/70 hover:border-brand-300 hover:text-brand-600"
                    >
                      Limpar país
                    </button>
                  )}
                </div>

                {/* Tracking Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  {[
                    ["Visitantes únicos", formatInt(trackingData.totalVisitors)],
                    ["Visitas à página", formatInt(trackingData.totalViews)],
                    ["Cliques no botão", formatInt(trackingData.totalClicks)],
                    [
                      "Visitantes que clicaram",
                      formatPercent(trackingData.conversion),
                    ],
                  ].map(([label, value]) => (
                    <article
                      key={label}
                      className="rounded-3xl border border-slate-200/80 bg-white p-5 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]"
                    >
                      <span className="text-xs font-semibold text-ink/55">{label}</span>
                      <p className="mt-3 font-display text-2xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                        {value}
                      </p>
                    </article>
                  ))}
                </div>

                {/* Countries Breakdown */}
                <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <div className="flex items-center justify-between">
                    <div>
                      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                        Origem dos visitantes
                      </h2>
                      <p className="text-xs text-ink/55">
                        Clique em um país para filtrar a tabela de visitantes
                      </p>
                    </div>
                  </div>

                  <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                    {trackingData.countries.map((c) => {
                      const selected = trackingCountry === c.code;
                      return (
                        <button
                          key={c.code}
                          type="button"
                          onClick={() =>
                            setTrackingCountry(selected ? "" : c.code)
                          }
                          className={`rounded-2xl border p-3.5 text-left transition ${
                            selected
                              ? "border-brand-500 bg-brand-50"
                              : "border-slate-200/80 bg-mist/35 hover:border-brand-200 hover:bg-white"
                          }`}
                        >
                          <strong className="block text-sm font-semibold text-ink">
                            {c.name}
                          </strong>
                          <span className="mt-1 block text-xs text-ink/60 tabular-nums">
                            {formatInt(c.visitors)} visitantes · {formatInt(c.clicks)} cliques
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </article>

                {/* Recent Visitors Table */}
                <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h2 className="font-display text-lg font-bold tracking-[-0.02em] text-ink">
                        Visitantes recentes
                      </h2>
                      <p className="text-xs text-ink/55">
                        Localização aproximada estimada via rede, sem coleta de GPS
                      </p>
                    </div>
                    <span className="text-xs text-ink/45">Horário de Brasília</span>
                  </div>

                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full border-collapse whitespace-nowrap text-left text-sm">
                      <thead>
                        <tr className="border-b border-slate-100 text-[11px] font-bold uppercase tracking-[0.08em] text-ink/45">
                          <th className="py-3 pr-4">Visitante</th>
                          <th className="px-4 py-3">Localização estimada</th>
                          <th className="px-4 py-3">Idioma</th>
                          <th className="px-4 py-3">Origem / campanha</th>
                          <th className="px-4 py-3">Último acesso</th>
                          <th className="py-3 pl-4 text-right">Atividade</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {trackingData.visitors.map((v) => (
                          <tr key={v.visitorId} className="hover:bg-mist/30">
                            <td className="py-3.5 pr-4">
                              <code className="rounded-lg bg-mist px-2 py-1 text-xs font-semibold text-ink/75">
                                {v.visitorId.slice(0, 8)}
                              </code>
                            </td>
                            <td className="px-4 py-3.5 text-ink">
                              {v.city}, {v.region} ·{" "}
                              <span className="text-ink/60">{v.countryName}</span>
                            </td>
                            <td className="px-4 py-3.5 text-ink/70">{v.locale}</td>
                            <td className="px-4 py-3.5 text-xs text-ink/65">{v.origin}</td>
                            <td className="px-4 py-3.5 text-xs text-ink/60">{v.lastSeen}</td>
                            <td className="py-3.5 pl-4 text-right text-xs tabular-nums">
                              <span className="text-ink/60">{v.views} visitas</span> ·{" "}
                              <strong className="font-semibold text-brand-700">
                                {v.clicks} cliques
                              </strong>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </article>
              </section>
            )}

            {/* ================================================================= */}
            {/* PRINCIPAL ADMIN: ACCESS & USER APPROVALS VIEW */}
            {/* ================================================================= */}
            {showApprovalsSection && (
              <section className="mt-6 space-y-5">
                {/* Summary Counters */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                  <article className="rounded-3xl border border-amber-200/80 bg-white p-5">
                    <span className="text-xs font-semibold text-amber-700">
                      Aguardando aprovação
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.filter((u) => u.status === "pending").length}
                    </p>
                  </article>
                  <article className="rounded-3xl border border-emerald-200/80 bg-white p-5">
                    <span className="text-xs font-semibold text-emerald-700">
                      Acessos liberados
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.filter((u) => u.status === "approved").length}
                    </p>
                  </article>
                  <article className="rounded-3xl border border-rose-200/80 bg-white p-5">
                    <span className="text-xs font-semibold text-rose-700">
                      Contas bloqueadas
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.filter((u) => u.status === "blocked").length}
                    </p>
                  </article>
                  <article className="rounded-3xl border border-slate-200/80 bg-white p-5">
                    <span className="text-xs font-semibold text-ink/55">
                      Total de cadastros
                    </span>
                    <p className="mt-2 font-display text-3xl font-bold text-ink tabular-nums">
                      {users.length}
                    </p>
                  </article>
                </div>

                <article className="rounded-3xl border border-slate-200/80 bg-white p-6 shadow-[0_12px_28px_-20px_rgba(23,33,45,0.12)]">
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
                        placeholder="Buscar por usuário…"
                        className="h-10 w-full rounded-full border border-slate-200 bg-mist/40 px-4 text-xs text-ink outline-none transition focus:border-brand-500 focus:bg-white"
                      />
                    </div>
                  </div>

                  {loadingUsers ? (
                    <div className="py-12 text-center text-sm text-ink/55">
                      Carregando solicitações de acesso…
                    </div>
                  ) : filteredUsers.length === 0 ? (
                    <div className="mt-5 rounded-2xl border border-dashed border-slate-200 bg-mist/35 py-12 text-center">
                      <p className="font-display text-base font-semibold text-ink">
                        Nenhuma conta neste filtro
                      </p>
                      <p className="mt-1 text-xs text-ink/55">
                        Novos cadastros criados em mepriv.com/admin aparecerão aqui para sua
                        liberação.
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
              </section>
            )}
          </div>
        </main>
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
