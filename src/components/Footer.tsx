import { site } from "../data/site";

export function Footer() {
  return (
    <footer className="border-t border-slate-100 bg-white">
      <div className="mx-auto w-full max-w-[1240px] px-5 py-10 lg:px-8">
        <div className="flex flex-col gap-8 sm:flex-row sm:items-start sm:justify-between">
          <div className="max-w-xs">
            <img
              src="/brand/logo-mepriv-criadora.png"
              alt={site.brand}
              className="h-9 w-auto"
            />
            <p className="mt-4 text-sm leading-relaxed text-ink/55">
              Conteúdo exclusivo de criadores independentes, com privacidade e
              segurança.
            </p>
          </div>

          <nav
            className="grid grid-cols-2 gap-x-10 gap-y-3 text-sm sm:flex sm:gap-10"
            aria-label="Rodapé"
          >
            {site.footerLinks.map((link) => (
              <a
                key={link.label}
                href={link.href}
                className="text-ink/60 transition hover:text-brand-600"
              >
                {link.label}
              </a>
            ))}
          </nav>
        </div>

        <div className="mt-10 flex flex-col gap-3 border-t border-slate-100 pt-6 text-xs text-ink/45 sm:flex-row sm:items-center sm:justify-between">
          <span>
            © {new Date().getFullYear()} {site.brand}. Todos os direitos
            reservados.
          </span>

          <span className="inline-flex items-center gap-2">
            <span className="grid h-6 w-6 place-items-center rounded-full border border-slate-200 text-[10px] font-bold text-ink/60">
              18+
            </span>
            Conteúdo para maiores de 18 anos.
          </span>
        </div>
      </div>
    </footer>
  );
}
