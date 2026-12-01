import { useState, type FormEvent } from "react";
import {
  AdminAuthError,
  loginAdmin,
  registerAdminAccount,
} from "./adminClient";
import type { AdminUser, StorageMode } from "./types";

interface AdminAuthViewProps {
  onAuthenticated: (payload: {
    user: AdminUser;
    goal: number;
    mode: StorageMode;
  }) => void;
}

export function AdminAuthView({ onAuthenticated }: AdminAuthViewProps) {
  const [tab, setTab] = useState<"login" | "register">("login");

  // Login state
  const [loginIdentifier, setLoginIdentifier] = useState("");
  const [loginPassword, setLoginPassword] = useState("");
  const [showLoginPassword, setShowLoginPassword] = useState(false);

  // Register state
  const [regUsername, setRegUsername] = useState("");
  const [regPassword, setRegPassword] = useState("");
  const [regConfirmPassword, setRegConfirmPassword] = useState("");
  const [showRegPassword, setShowRegPassword] = useState(false);
  const [showRegConfirm, setShowRegConfirm] = useState(false);
  const [registeredUsername, setRegisteredUsername] = useState<string | null>(null);

  // Shared status state
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [pendingAccountName, setPendingAccountName] = useState<string | null>(null);

  const passwordsTyped = regPassword.length > 0 && regConfirmPassword.length > 0;
  const passwordsMatch = passwordsTyped && regPassword === regConfirmPassword;
  const passwordsMismatch = passwordsTyped && regPassword !== regConfirmPassword;

  function switchTab(nextTab: "login" | "register") {
    setTab(nextTab);
    setErrorMessage("");
    setPendingAccountName(null);
    setRegisteredUsername(null);
  }

  async function handleLoginSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setPendingAccountName(null);
    setSubmitting(true);

    try {
      const result = await loginAdmin(loginIdentifier, loginPassword);
      onAuthenticated(result);
    } catch (err) {
      if (err instanceof AdminAuthError && err.code === "PENDING_APPROVAL") {
        setPendingAccountName(err.username || loginIdentifier.trim().toLowerCase());
      } else if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Não foi possível entrar. Tente novamente.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function handleRegisterSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage("");
    setPendingAccountName(null);

    if (regPassword !== regConfirmPassword) {
      setErrorMessage(
        "As senhas digitadas não conferem. Confirme exatamente a mesma senha nos dois campos."
      );
      return;
    }

    setSubmitting(true);
    try {
      const created = await registerAdminAccount(
        regUsername,
        regPassword,
        regConfirmPassword
      );
      setRegisteredUsername(created.username);
      setRegUsername("");
      setRegPassword("");
      setRegConfirmPassword("");
    } catch (err) {
      if (err instanceof Error) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage("Não foi possível criar a conta.");
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="min-h-screen bg-mist/45 text-ink">
      <div className="mx-auto grid min-h-screen w-full max-w-[1320px] lg:grid-cols-[minmax(0,1.04fr)_minmax(0,0.96fr)] lg:gap-6 lg:p-6">
        {/* Left Showcase matching mepriv Home & CreatorCTA */}
        <section
          aria-label="Apresentação do painel mepriv"
          className="relative hidden flex-col justify-between overflow-hidden rounded-[32px] bg-gradient-to-br from-[#EFF9FF] via-[#DDF2FF] to-[#BCE7FF] p-10 lg:flex xl:p-12"
        >
          <div className="flex items-center justify-between">
            <a href="/" aria-label="mepriv — início" className="inline-flex items-center gap-3">
              <img
                src="/brand/logo-mepriv.png"
                alt="mepriv"
                className="h-10 w-auto"
              />
              <span className="rounded-full border border-brand-200 bg-white/80 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.14em] text-brand-700">
                Admin
              </span>
            </a>

            <a
              href="/"
              className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/80 bg-white/75 px-4 text-xs font-semibold text-ink/80 backdrop-blur transition hover:bg-white hover:text-brand-600"
            >
              ← Voltar ao início
            </a>
          </div>

          <div className="my-auto py-8">
            <span className="eyebrow">
              <span className="h-px w-6 bg-brand-500" />
              Gestão estratégica
            </span>

            <h1 className="mt-3 font-display text-[40px] font-bold leading-[1.06] tracking-[-0.03em] text-ink xl:text-[46px]">
              Controle total da operação{" "}
              <span className="text-brand-600">mepriv.</span>
            </h1>

            <p className="mt-4 max-w-[440px] text-[15px] leading-relaxed text-ink/70">
              Acompanhe faturamento, canais, criadoras, metas mensais e relatórios
              consolidados em um ambiente exclusivo com acesso controlado.
            </p>

            {/* Operational Preview Card inspired by privame reference */}
            <div className="mt-8 rounded-3xl border border-white/90 bg-white/90 p-6 shadow-[0_24px_54px_-26px_rgba(0,112,204,0.32)] backdrop-blur">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold uppercase tracking-[0.12em] text-ink/50">
                  Visão consolidada · 30 dias
                </span>
                <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
                  ↗ 18,4% no período
                </span>
              </div>

              <div className="mt-3 flex items-baseline justify-between gap-4">
                <p className="font-display text-3xl font-bold tracking-[-0.03em] text-ink tabular-nums">
                  R$ 184.760
                </p>
                <span className="text-xs font-medium text-ink/55">
                  Meta mensal: 71% concluída
                </span>
              </div>

              <svg
                viewBox="0 0 520 96"
                preserveAspectRatio="none"
                aria-hidden="true"
                className="mt-4 h-20 w-full"
              >
                <defs>
                  <linearGradient id="authChartFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="0" stopColor="#00AAFF" stopOpacity="0.24" />
                    <stop offset="1" stopColor="#00AAFF" stopOpacity="0" />
                  </linearGradient>
                </defs>
                <path
                  d="M0 78 C58 72 72 52 128 56 S210 68 264 42 S352 22 404 32 S468 12 520 14 V96 H0 Z"
                  fill="url(#authChartFill)"
                />
                <path
                  d="M0 78 C58 72 72 52 128 56 S210 68 264 42 S352 22 404 32 S468 12 520 14"
                  fill="none"
                  stroke="#00AAFF"
                  strokeWidth="2.6"
                  strokeLinecap="round"
                />
              </svg>

              <div className="mt-3 grid grid-cols-3 gap-2.5 border-t border-slate-100 pt-3.5 text-xs">
                <div className="rounded-2xl bg-mist/65 px-3 py-2">
                  <span className="block text-ink/55">OnlyFans</span>
                  <strong className="mt-0.5 block font-semibold text-ink tabular-nums">
                    R$ 88,7 mil
                  </strong>
                </div>
                <div className="rounded-2xl bg-mist/65 px-3 py-2">
                  <span className="block text-ink/55">Privacy</span>
                  <strong className="mt-0.5 block font-semibold text-ink tabular-nums">
                    R$ 64,7 mil
                  </strong>
                </div>
                <div className="rounded-2xl bg-mist/65 px-3 py-2">
                  <span className="block text-ink/55">Telegram</span>
                  <strong className="mt-0.5 block font-semibold text-ink tabular-nums">
                    R$ 31,4 mil
                  </strong>
                </div>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-4 border-t border-brand-200/70 pt-6">
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/85">
                <img
                  src="/brand/icone-privacidade.svg"
                  alt=""
                  className="h-5 w-5"
                  aria-hidden="true"
                />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink">Acesso sob aprovação</p>
                <p className="text-[11px] text-ink/60">
                  Liberação exclusiva pelo admin principal.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-white/85">
                <img
                  src="/brand/icone-acesso.svg"
                  alt=""
                  className="h-5 w-5"
                  aria-hidden="true"
                />
              </span>
              <div>
                <p className="text-xs font-semibold text-ink">Cadastro direto</p>
                <p className="text-[11px] text-ink/60">
                  Apenas usuário e senha, sem e-mail.
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* Right Form Area */}
        <section className="flex flex-col justify-center px-5 py-8 sm:px-10 lg:px-12">
          <div className="mx-auto w-full max-w-[440px]">
            {/* Mobile Top Header */}
            <div className="mb-8 flex items-center justify-between lg:hidden">
              <a href="/" aria-label="mepriv — início" className="inline-flex items-center gap-2.5">
                <img
                  src="/brand/logo-mepriv.png"
                  alt="mepriv"
                  className="h-9 w-auto"
                />
                <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700">
                  Admin
                </span>
              </a>
              <a
                href="/"
                className="text-xs font-semibold text-ink/65 transition hover:text-brand-600"
              >
                ← Início
              </a>
            </div>

            <div className="rounded-[28px] border border-slate-200/85 bg-white p-6 shadow-[0_20px_50px_-28px_rgba(23,33,45,0.16)] sm:p-8">
              {/* Segmented Tab Switch */}
              <div
                role="tablist"
                aria-label="Acesso ao painel"
                className="grid grid-cols-2 rounded-full bg-mist p-1"
              >
                <button
                  id="tab-login"
                  role="tab"
                  type="button"
                  aria-selected={tab === "login"}
                  onClick={() => switchTab("login")}
                  className={`h-10 rounded-full text-sm font-semibold transition ${
                    tab === "login"
                      ? "bg-white text-ink shadow-sm"
                      : "text-ink/60 hover:text-ink"
                  }`}
                >
                  Entrar
                </button>
                <button
                  id="tab-register"
                  role="tab"
                  type="button"
                  aria-selected={tab === "register"}
                  onClick={() => switchTab("register")}
                  className={`h-10 rounded-full text-sm font-semibold transition ${
                    tab === "register"
                      ? "bg-white text-ink shadow-sm"
                      : "text-ink/60 hover:text-ink"
                  }`}
                >
                  Criar conta
                </button>
              </div>

              {tab === "login" ? (
                <div className="mt-7">
                  <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                    Acessar painel admin
                  </h2>
                  <p className="mt-1.5 text-sm text-ink/60">
                    Entre com seu usuário autorizado ou conta de administrador.
                  </p>

                  {pendingAccountName && (
                    <div
                      role="status"
                      className="mt-5 rounded-2xl border border-amber-200 bg-amber-50/90 p-4 text-sm text-amber-950"
                    >
                      <div className="flex items-center gap-2 font-semibold text-amber-900">
                        <span className="inline-block h-2 w-2 rounded-full bg-amber-500" />
                        Aguardando aprovação do administrador
                      </div>
                      <p className="mt-1.5 text-xs leading-relaxed text-amber-900/85">
                        A conta <strong>{pendingAccountName}</strong> já está
                        cadastrada, mas o acesso ao painel só é liberado após aprovação do
                        admin principal (<strong>valdickalves19@gmail.com</strong>).
                      </p>
                    </div>
                  )}

                  {errorMessage && (
                    <div
                      role="alert"
                      className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium leading-relaxed text-rose-700"
                    >
                      {errorMessage}
                    </div>
                  )}

                  <form onSubmit={handleLoginSubmit} className="mt-6 space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="login-identifier"
                        className="block text-xs font-semibold uppercase tracking-[0.08em] text-ink/70"
                      >
                        Usuário ou login
                      </label>
                      <input
                        id="login-identifier"
                        name="identifier"
                        type="text"
                        autoComplete="username"
                        value={loginIdentifier}
                        onChange={(e) => setLoginIdentifier(e.target.value)}
                        placeholder="Seu usuário"
                        required
                        className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200 bg-mist/35 px-4 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="login-password"
                        className="block text-xs font-semibold uppercase tracking-[0.08em] text-ink/70"
                      >
                        Senha
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="login-password"
                          name="password"
                          type={showLoginPassword ? "text" : "password"}
                          autoComplete="current-password"
                          value={loginPassword}
                          onChange={(e) => setLoginPassword(e.target.value)}
                          placeholder="Digite sua senha"
                          required
                          className="h-12 w-full rounded-2xl border border-slate-200 bg-mist/35 pl-4 pr-20 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
                        />
                        <button
                          id="toggle-login-password"
                          type="button"
                          onClick={() => setShowLoginPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-ink/55 transition hover:bg-slate-100 hover:text-brand-600"
                        >
                          {showLoginPassword ? "Ocultar" : "Mostrar"}
                        </button>
                      </div>
                    </div>

                    <button
                      id="submit-login"
                      type="submit"
                      disabled={submitting}
                      className="btn-primary mt-2 w-full disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? "Verificando acesso…" : "Entrar no painel"}
                      {!submitting && <span aria-hidden="true">→</span>}
                    </button>
                  </form>

                  <p className="mt-6 text-center text-xs text-ink/60">
                    Ainda não possui cadastro?{" "}
                    <button
                      type="button"
                      onClick={() => switchTab("register")}
                      className="font-semibold text-brand-600 hover:underline"
                    >
                      Solicitar acesso com usuário e senha
                    </button>
                  </p>
                </div>
              ) : registeredUsername ? (
                <div className="mt-7 text-center">
                  <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-brand-50 text-brand-600">
                    <svg
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="2"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      className="h-7 w-7"
                      aria-hidden="true"
                    >
                      <path d="M20 6 9 17l-5-5" />
                    </svg>
                  </div>

                  <span className="mt-4 inline-flex items-center gap-1.5 rounded-full border border-amber-200 bg-amber-50 px-3 py-1 text-xs font-semibold text-amber-800">
                    <span className="h-1.5 w-1.5 rounded-full bg-amber-500" />
                    Aguardando aprovação
                  </span>

                  <h2 className="mt-3 font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                    Conta criada com sucesso!
                  </h2>

                  <p className="mt-2 text-sm leading-relaxed text-ink/65">
                    O usuário <strong className="text-ink">{registeredUsername}</strong> foi
                    registrado sem necessidade de confirmação por e-mail.
                  </p>

                  <div className="mt-4 rounded-2xl border border-slate-100 bg-mist/60 p-4 text-left text-xs leading-relaxed text-ink/70">
                    Por segurança, o acesso ao painel fica bloqueado até que o administrador
                    principal (<strong className="text-ink">valdickalves19@gmail.com</strong>)
                    aprove sua solicitação. Assim que aprovado, basta entrar com seu usuário e
                    senha.
                  </div>

                  <button
                    id="back-to-login-after-register"
                    type="button"
                    onClick={() => {
                      setLoginIdentifier(registeredUsername);
                      switchTab("login");
                    }}
                    className="btn-primary mt-6 w-full"
                  >
                    Ir para tela de login →
                  </button>
                </div>
              ) : (
                <div className="mt-7">
                  <h2 className="font-display text-2xl font-bold tracking-[-0.02em] text-ink">
                    Criar conta de acesso
                  </h2>
                  <p className="mt-1.5 text-sm text-ink/60">
                    Escolha apenas um usuário e uma senha. Não é necessário informar Gmail.
                  </p>

                  {errorMessage && (
                    <div
                      role="alert"
                      className="mt-5 rounded-2xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium leading-relaxed text-rose-700"
                    >
                      {errorMessage}
                    </div>
                  )}

                  <form onSubmit={handleRegisterSubmit} className="mt-6 space-y-4" noValidate>
                    <div>
                      <label
                        htmlFor="register-username"
                        className="block text-xs font-semibold uppercase tracking-[0.08em] text-ink/70"
                      >
                        Usuário
                      </label>
                      <input
                        id="register-username"
                        name="username"
                        type="text"
                        autoComplete="username"
                        value={regUsername}
                        onChange={(e) => setRegUsername(e.target.value)}
                        placeholder="ex.: joaosilva"
                        minLength={3}
                        maxLength={40}
                        required
                        className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200 bg-mist/35 px-4 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
                      />
                      <span className="mt-1 block text-[11px] text-ink/50">
                        Use de 3 a 40 letras, números, ponto, hífen ou underline.
                      </span>
                    </div>

                    <div>
                      <label
                        htmlFor="register-password"
                        className="block text-xs font-semibold uppercase tracking-[0.08em] text-ink/70"
                      >
                        Senha
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="register-password"
                          name="password"
                          type={showRegPassword ? "text" : "password"}
                          autoComplete="new-password"
                          value={regPassword}
                          onChange={(e) => setRegPassword(e.target.value)}
                          placeholder="Mínimo de 6 caracteres"
                          minLength={6}
                          maxLength={128}
                          required
                          className="h-12 w-full rounded-2xl border border-slate-200 bg-mist/35 pl-4 pr-20 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
                        />
                        <button
                          id="toggle-register-password"
                          type="button"
                          onClick={() => setShowRegPassword((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-ink/55 transition hover:bg-slate-100 hover:text-brand-600"
                        >
                          {showRegPassword ? "Ocultar" : "Mostrar"}
                        </button>
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor="register-confirm-password"
                        className="block text-xs font-semibold uppercase tracking-[0.08em] text-ink/70"
                      >
                        Confirmar senha
                      </label>
                      <div className="relative mt-1.5">
                        <input
                          id="register-confirm-password"
                          name="confirmPassword"
                          type={showRegConfirm ? "text" : "password"}
                          autoComplete="new-password"
                          value={regConfirmPassword}
                          onChange={(e) => setRegConfirmPassword(e.target.value)}
                          placeholder="Repita a mesma senha"
                          minLength={6}
                          maxLength={128}
                          required
                          className={`h-12 w-full rounded-2xl border bg-mist/35 pl-4 pr-20 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:bg-white focus:ring-4 ${
                            passwordsMismatch
                              ? "border-rose-300 focus:border-rose-500 focus:ring-rose-500/10"
                              : passwordsMatch
                              ? "border-emerald-300 focus:border-emerald-500 focus:ring-emerald-500/10"
                              : "border-slate-200 focus:border-brand-500 focus:ring-brand-500/10"
                          }`}
                        />
                        <button
                          id="toggle-register-confirm"
                          type="button"
                          onClick={() => setShowRegConfirm((v) => !v)}
                          className="absolute right-3 top-1/2 -translate-y-1/2 rounded-lg px-2 py-1 text-xs font-semibold text-ink/55 transition hover:bg-slate-100 hover:text-brand-600"
                        >
                          {showRegConfirm ? "Ocultar" : "Mostrar"}
                        </button>
                      </div>

                      {passwordsMatch && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-emerald-600">
                          <span aria-hidden="true">✓</span> As senhas conferem.
                        </p>
                      )}
                      {passwordsMismatch && (
                        <p className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-rose-600">
                          <span aria-hidden="true">✕</span> As senhas não coincidem. Digite a
                          mesma senha nos dois campos.
                        </p>
                      )}
                    </div>

                    <div className="rounded-2xl border border-brand-100 bg-brand-50/60 px-4 py-3 text-xs leading-relaxed text-ink/70">
                      Após criar sua conta, o acesso será liberado mediante aprovação do
                      administrador principal.
                    </div>

                    <button
                      id="submit-register"
                      type="submit"
                      disabled={submitting || passwordsMismatch}
                      className="btn-primary mt-2 w-full disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      {submitting ? "Criando conta…" : "Criar conta e solicitar acesso"}
                      {!submitting && <span aria-hidden="true">→</span>}
                    </button>
                  </form>
                </div>
              )}
            </div>

            <p className="mt-6 text-center text-xs text-ink/45">
              © {new Date().getFullYear()} mepriv · Painel administrativo restrito
            </p>
          </div>
        </section>
      </div>
    </div>
  );
}
