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
    <main className="min-h-screen bg-white text-ink lg:grid lg:grid-cols-[minmax(380px,0.92fr)_minmax(0,1.08fr)]">
      {/* Left Showcase modeled on Privame Links auth-showcase + mepriv Home palette */}
      <section
        aria-label="Sobre o mepriv links"
        className="relative hidden flex-col justify-between overflow-hidden bg-gradient-to-br from-[#EFF9FF] via-[#DDF2FF] to-[#BCE7FF] px-11 py-11 lg:flex xl:px-14"
      >
        {/* Subtle concentric rings inspired by Privame Links showcase */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute -right-64 top-[14%] h-[560px] w-[560px] rounded-full border border-brand-500/15 shadow-[0_0_0_48px_rgba(0,170,255,0.03),0_0_0_96px_rgba(0,170,255,0.025),0_0_0_148px_rgba(0,170,255,0.02)]"
        />

        <div className="relative z-10 flex items-center justify-between">
          <a href="/" aria-label="mepriv — início" className="inline-flex items-center gap-2.5">
            <img
              src="/brand/logo-mepriv.png"
              alt="mepriv"
              className="h-10 w-auto"
            />
            <span className="rounded-full border border-brand-200 bg-white/85 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700">
              links
            </span>
          </a>

          <a
            href="/"
            className="inline-flex h-9 items-center gap-1.5 rounded-full border border-white/90 bg-white/80 px-4 text-xs font-semibold text-ink/80 backdrop-blur transition hover:bg-white hover:text-brand-600"
          >
            ← Voltar ao início
          </a>
        </div>

        <div className="relative z-10 my-auto max-w-[470px] py-10">
          <span className="eyebrow">
            <span className="h-px w-6 bg-brand-500" />
            Sua presença, em um só lugar
          </span>

          <h1 className="mt-5 font-display text-[44px] font-bold leading-[1.05] tracking-[-0.03em] text-ink xl:text-[56px]">
            Um link.
            <span className="block">
              Todo o seu <span className="text-brand-500">mundo.</span>
            </span>
          </h1>

          <p className="mt-5 max-w-[395px] text-[15px] leading-relaxed text-ink/70">
            Crie uma página bonita para sua bio, reúna o que importa e compartilhe
            um endereço fácil de lembrar.
          </p>

          {/* Clean bio link pill preview */}
          <div className="mt-8 inline-flex items-center gap-3 rounded-2xl border border-white/90 bg-white/85 px-4 py-3 shadow-[0_18px_42px_-24px_rgba(0,112,204,0.35)] backdrop-blur">
            <span className="grid h-9 w-9 place-items-center rounded-xl bg-brand-500 text-sm font-bold text-white">
              ↗
            </span>
            <div>
              <p className="text-xs font-bold text-ink">mepriv.com/seunome</p>
              <p className="text-[11px] text-ink/55">
                Endereço curto pronto para compartilhar na bio
              </p>
            </div>
          </div>
        </div>

        <div className="relative z-10 flex items-center justify-between border-t border-brand-200/70 pt-6 text-xs text-ink/65">
          <span>Seu espaço digital, com a sua identidade.</span>
          <span className="font-semibold text-brand-700">Acesso sob aprovação</span>
        </div>
      </section>

      {/* Right Auth Form Panel */}
      <section className="flex min-h-screen flex-col justify-center bg-[#F8FAFD] px-5 py-9 sm:px-10 lg:bg-white lg:px-12">
        <div className="mx-auto w-full max-w-[408px]">
          {/* Mobile Brand Header */}
          <div className="mb-10 flex items-center justify-between lg:hidden">
            <a href="/" aria-label="mepriv — início" className="inline-flex items-center gap-2">
              <img
                src="/brand/logo-mepriv.png"
                alt="mepriv"
                className="h-9 w-auto"
              />
              <span className="rounded-full border border-brand-200 bg-brand-50 px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-[0.14em] text-brand-700">
                links
              </span>
            </a>
            <a
              href="/"
              className="text-xs font-semibold text-ink/65 transition hover:text-brand-600"
            >
              ← Início
            </a>
          </div>

          <div className="rounded-[28px] border border-slate-200/80 bg-white p-6 shadow-[0_20px_50px_-30px_rgba(23,33,45,0.14)] sm:p-8 lg:border-slate-100 lg:shadow-none lg:p-0">
            {/* Segmented Mode Switch */}
            <div
              role="tablist"
              aria-label="Acesso ao espaço mepriv"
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
              <div className="mt-8">
                <h2 className="font-display text-[28px] font-bold leading-tight tracking-[-0.025em] text-ink">
                  Que bom ter você de volta
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink/60">
                  Entre para gerenciar suas páginas de links e acompanhar os acessos.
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
                      A conta <strong>{pendingAccountName}</strong> já foi criada, mas a
                      liberação de acesso depende da aprovação do admin principal (
                      <strong>valdickalves19@gmail.com</strong>).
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
                      className="block text-xs font-semibold text-ink/75"
                    >
                      Usuário
                    </label>
                    <input
                      id="login-identifier"
                      name="identifier"
                      type="text"
                      autoComplete="username"
                      value={loginIdentifier}
                      onChange={(e) => setLoginIdentifier(e.target.value)}
                      placeholder="Seu usuário de acesso"
                      required
                      className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200 bg-mist/35 px-4 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="login-password"
                      className="block text-xs font-semibold text-ink/75"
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
                        placeholder="Sua senha"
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
                    {submitting ? "Entrando…" : "Entrar na minha conta"}
                    {!submitting && <span aria-hidden="true">→</span>}
                  </button>
                </form>

                <p className="mt-6 text-center text-xs text-ink/60">
                  Ainda não tem uma conta?{" "}
                  <button
                    type="button"
                    onClick={() => switchTab("register")}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    Criar conta
                  </button>
                </p>
              </div>
            ) : registeredUsername ? (
              <div className="mt-8 text-center">
                <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-50 text-brand-600">
                  <svg
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.2"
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
                  cadastrado sem necessidade de confirmação por Gmail.
                </p>

                <div className="mt-4 rounded-2xl border border-slate-100 bg-mist/60 p-4 text-left text-xs leading-relaxed text-ink/70">
                  Para liberar seu espaço, o administrador principal (
                  <strong className="text-ink">valdickalves19@gmail.com</strong>) precisa
                  aprovar seu cadastro. Assim que aprovado, você já poderá entrar com seu
                  usuário e senha.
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
                  Ir para o login →
                </button>
              </div>
            ) : (
              <div className="mt-8">
                <h2 className="font-display text-[28px] font-bold leading-tight tracking-[-0.025em] text-ink">
                  Crie seu espaço
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-ink/60">
                  Cadastre-se apenas com usuário e senha para criar suas páginas de links.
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
                      className="block text-xs font-semibold text-ink/75"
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
                      placeholder="Escolha seu usuário (ex.: seunome)"
                      minLength={3}
                      maxLength={40}
                      required
                      className="mt-1.5 h-12 w-full rounded-2xl border border-slate-200 bg-mist/35 px-4 text-sm text-ink outline-none transition placeholder:text-ink/35 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
                    />
                    <span className="mt-1 block text-[11px] text-ink/50">
                      Sem necessidade de e-mail. Use de 3 a 40 letras, números, ponto, hífen
                      ou underline.
                    </span>
                  </div>

                  <div>
                    <label
                      htmlFor="register-password"
                      className="block text-xs font-semibold text-ink/75"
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
                        placeholder="Pelo menos 6 caracteres"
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
                      className="block text-xs font-semibold text-ink/75"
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
                        placeholder="Digite a mesma senha novamente"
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
                        <span aria-hidden="true">✕</span> As senhas não coincidem. Repita a
                        mesma senha para não criar com erro.
                      </p>
                    )}
                  </div>

                  <button
                    id="submit-register"
                    type="submit"
                    disabled={submitting || passwordsMismatch}
                    className="btn-primary mt-2 w-full disabled:cursor-not-allowed disabled:opacity-60"
                  >
                    {submitting ? "Criando conta…" : "Criar minha conta"}
                    {!submitting && <span aria-hidden="true">→</span>}
                  </button>
                </form>

                <p className="mt-6 text-center text-xs text-ink/60">
                  Já tem uma conta?{" "}
                  <button
                    type="button"
                    onClick={() => switchTab("login")}
                    className="font-semibold text-brand-600 hover:underline"
                  >
                    Entrar
                  </button>
                </p>
              </div>
            )}
          </div>
        </div>
      </section>
    </main>
  );
}
