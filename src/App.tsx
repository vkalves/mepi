export default function App() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-ink-950">
      <div className="pointer-events-none absolute inset-0 bg-grid" aria-hidden />
      <div
        className="pointer-events-none absolute -top-48 left-1/2 h-[560px] w-[560px] -translate-x-1/2 rounded-full bg-accent/10 blur-[140px]"
        aria-hidden
      />

      <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between px-6 py-8">
        <span className="text-lg font-semibold tracking-[0.35em] text-white">
          MEPI
        </span>
        <span className="rounded-full border border-white/10 px-3 py-1 text-[11px] uppercase tracking-[0.2em] text-zinc-400">
          Em construção
        </span>
      </header>

      <main className="relative z-10 flex flex-1 items-center">
        <div className="mx-auto w-full max-w-6xl px-6 pb-20">
          <p className="mb-6 text-xs font-medium uppercase tracking-[0.3em] text-accent">
            Site institucional
          </p>

          <h1 className="text-balance max-w-3xl text-5xl font-semibold leading-[1.05] tracking-tight text-white sm:text-6xl md:text-7xl">
            Estamos preparando algo novo.
          </h1>

          <p className="mt-6 max-w-xl text-base leading-relaxed text-zinc-400 sm:text-lg">
            O novo site do MEPI está em desenvolvimento. Em breve você encontrará
            aqui quem somos, o que fazemos e como falar com a gente.
          </p>

          <div className="mt-10 flex flex-wrap items-center gap-x-6 gap-y-3 text-sm text-zinc-500">
            <span className="flex items-center gap-2">
              <span className="h-1.5 w-1.5 rounded-full bg-accent" />
              Primeira versão em breve
            </span>
            <span className="hidden h-4 w-px bg-white/10 sm:block" />
            <span>Volte novamente em alguns dias</span>
          </div>
        </div>
      </main>

      <footer className="relative z-10 border-t border-white/5">
        <div className="mx-auto flex w-full max-w-6xl flex-col gap-2 px-6 py-6 text-xs text-zinc-600 sm:flex-row sm:items-center sm:justify-between">
          <span>© {new Date().getFullYear()} MEPI. Todos os direitos reservados.</span>
          <span>Feito com cuidado.</span>
        </div>
      </footer>
    </div>
  );
}
