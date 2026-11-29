import { ArrowRightIcon, LockIcon } from "./icons";

export function CreatorsSection() {
  return (
    <section className="bg-white py-12 lg:py-16">
      <div className="mx-auto w-full max-w-[1240px] px-5 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-5">
          <div>
            <span className="eyebrow">
              <span className="h-px w-6 bg-brand-500" />
              Descubra
            </span>
            <h2 className="mt-2 font-display text-3xl font-bold tracking-[-0.02em] text-ink sm:text-4xl">
              Conheça nossos <span className="text-brand-500">criadores</span>
            </h2>
          </div>

          <a href="/" className="btn-outline hidden h-11 px-6 sm:inline-flex">
            Ver todos
            <ArrowRightIcon className="h-4 w-4" />
          </a>
        </div>

        <div className="mt-8 flex flex-col items-center justify-center rounded-3xl border border-dashed border-slate-200 bg-mist/60 px-6 py-16 text-center">
          <span className="grid h-14 w-14 place-items-center rounded-full bg-white text-brand-500 shadow-[0_10px_30px_-16px_rgba(0,140,255,0.9)]">
            <LockIcon className="h-6 w-6" />
          </span>
          <p className="mt-5 font-display text-lg font-semibold text-ink">
            Nenhum criador por aqui ainda
          </p>
          <p className="mt-2 max-w-sm text-sm leading-relaxed text-ink/60">
            Estamos preparando os primeiros perfis. Em breve você poderá explorar
            conteúdos exclusivos por aqui.
          </p>
          <a href="/" className="btn-primary mt-6 h-11 px-6">
            Explorar criadores
            <ArrowRightIcon className="h-4 w-4" />
          </a>
        </div>
      </div>
    </section>
  );
}
