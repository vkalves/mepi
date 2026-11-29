import { useState } from "react";
import { site } from "../data/site";
import { ChevronDownIcon, CloseIcon, MenuIcon, SearchIcon } from "./icons";

export function Header() {
  const [open, setOpen] = useState(false);

  return (
    <header className="sticky top-0 z-50 border-b border-slate-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex h-[76px] w-full max-w-[1240px] items-center gap-6 px-5 lg:gap-10 lg:px-8">
        <a href="/" aria-label={`${site.brand} — início`} className="shrink-0">
          <img
            src="/brand/logo-mepriv.png"
            alt={site.brand}
            className="h-9 w-auto sm:h-10 lg:h-11"
          />
        </a>

        <nav className="hidden items-center gap-7 lg:ml-10 lg:flex" aria-label="Principal">
          {site.nav.map((item) => {
            const active = item.label === "Início";
            return (
              <a
                key={item.label}
                href={item.href}
                aria-current={active ? "page" : undefined}
                className={`relative flex items-center gap-1 py-6 text-sm font-medium transition-colors ${
                  active ? "text-brand-600" : "text-ink/70 hover:text-brand-600"
                }`}
              >
                {item.label}
                {item.hasChildren && <ChevronDownIcon className="h-4 w-4" />}
                {active && (
                  <span className="absolute inset-x-0 -bottom-px h-0.5 rounded-full bg-brand-500" />
                )}
              </a>
            );
          })}
        </nav>

        <div className="ml-auto flex items-center gap-2 sm:gap-2.5">
          <a
            href="/"
            aria-label="Buscar"
            className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-ink/60 transition hover:bg-slate-200 hover:text-ink"
          >
            <SearchIcon className="h-[18px] w-[18px]" />
          </a>

          <a
            href="/"
            className="hidden h-10 items-center rounded-full border border-slate-200 px-5 text-sm font-semibold text-ink transition hover:border-brand-300 hover:text-brand-600 sm:inline-flex"
          >
            Entrar
          </a>

          <a
            href="/"
            className="hidden h-10 items-center rounded-full bg-ink px-5 text-sm font-semibold text-white transition hover:bg-ink/85 sm:inline-flex"
          >
            Assine agora
          </a>

          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="menu-mobile"
            aria-label={open ? "Fechar menu" : "Abrir menu"}
            className="grid h-10 w-10 place-items-center rounded-full bg-slate-100 text-ink transition hover:bg-slate-200 lg:hidden"
          >
            {open ? <CloseIcon className="h-5 w-5" /> : <MenuIcon className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {open && (
        <div id="menu-mobile" className="border-t border-slate-100 bg-white lg:hidden">
          <nav className="mx-auto flex max-w-[1240px] flex-col px-5 py-2" aria-label="Menu">
            {site.nav.map((item) => (
              <a
                key={item.label}
                href={item.href}
                onClick={() => setOpen(false)}
                className="flex items-center justify-between border-b border-slate-100 py-3.5 text-sm font-medium text-ink last:border-0"
              >
                {item.label}
                {item.hasChildren && <ChevronDownIcon className="h-4 w-4 text-slate-400" />}
              </a>
            ))}

            <div className="flex gap-2 py-4 sm:hidden">
              <a
                href="/"
                className="flex h-10 flex-1 items-center justify-center rounded-full border border-slate-200 text-sm font-semibold text-ink"
              >
                Entrar
              </a>
              <a
                href="/"
                className="flex h-10 flex-1 items-center justify-center rounded-full bg-ink text-sm font-semibold text-white"
              >
                Assine agora
              </a>
            </div>
          </nav>
        </div>
      )}
    </header>
  );
}
