import { ArrowRightIcon } from "./icons";

export function CreatorCTA() {
  return (
    <section className="bg-white pb-12 lg:pb-16">
      <div className="mx-auto w-full max-w-[1240px] px-5 lg:px-8">
        <div className="relative overflow-hidden rounded-[28px] bg-gradient-to-br from-[#EFF9FF] via-[#DDF2FF] to-[#B9E6FF]">
          <div className="grid items-center gap-4 p-8 sm:p-10 lg:grid-cols-[minmax(0,1fr)_auto] lg:gap-8 lg:p-12">
            <div className="max-w-[520px]">
              <span className="eyebrow">
                <span className="h-px w-6 bg-brand-500" />
                Seja um criador
              </span>

              <h2 className="mt-3 font-display text-[28px] font-bold leading-[1.1] tracking-[-0.02em] text-ink sm:text-[36px]">
                Transforme seu conteúdo em uma{" "}
                <span className="text-brand-500">fonte de renda.</span>
              </h2>

              <p className="mt-3 max-w-[430px] text-sm leading-relaxed text-ink/70 sm:text-[15px]">
                Compartilhe o que você ama, monetize seu conteúdo e tenha total
                controle sobre sua privacidade.
              </p>

              <a href="/" className="btn-primary mt-6 h-11 px-6">
                Começar agora
                <ArrowRightIcon className="h-4 w-4" />
              </a>
            </div>

            <img
              src="/brand/app-mepriv.png"
              alt="Aplicativo mepriv"
              className="mx-auto w-full max-w-[340px] lg:mx-0 lg:w-[440px] lg:max-w-none"
              width={401}
              height={220}
            />
          </div>
        </div>
      </div>
    </section>
  );
}
