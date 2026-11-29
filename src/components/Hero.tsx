import { site } from "../data/site";
import { ArrowRightIcon, LockIcon } from "./icons";

export function Hero() {
  return (
    <section className="relative overflow-hidden bg-white">
      <div className="mx-auto grid w-full max-w-[1240px] items-center gap-8 px-5 pb-10 pt-10 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.92fr)] lg:gap-4 lg:px-8 lg:pb-0 lg:pt-14">
        <div className="relative z-10 max-w-[560px]">
          <span className="inline-flex items-center gap-2 rounded-full border border-brand-100 bg-brand-50 px-3.5 py-1.5 text-xs font-medium text-ink/80">
            <LockIcon className="h-3.5 w-3.5 text-brand-600" />
            Conteúdo exclusivo
            <span className="h-1 w-1 rounded-full bg-brand-300" />
            <span className="font-semibold text-brand-600">100% seguro</span>
          </span>

          <h1 className="mt-5 font-display text-[40px] font-bold leading-[1.03] tracking-[-0.03em] text-ink sm:text-[54px] lg:text-[62px]">
            Seu mundo
            <span className="block text-brand-500">exclusivo</span>
            <span className="block">começa aqui.</span>
          </h1>

          <p className="mt-5 max-w-[440px] text-[15px] leading-relaxed text-ink/70 sm:text-base">
            {site.description}
          </p>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            <a href="/" className="btn-primary">
              Explorar criadores
              <ArrowRightIcon className="h-4 w-4" />
            </a>
            <a href="/" className="btn-outline">
              Quero ser criador
            </a>
          </div>
        </div>

        <div className="relative -mx-5 lg:mx-0 lg:-mr-8">
          <img
            src="/brand/hero-mepriv.jpg"
            alt="Modelo em lingerie diante do símbolo da mepriv"
            className="h-full w-full object-cover object-center lg:[mask-image:linear-gradient(to_right,transparent,#000_16%)]"
            width={632}
            height={414}
          />
        </div>
      </div>
    </section>
  );
}
