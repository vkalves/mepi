import { site } from "../data/site";

export function TrustBar() {
  return (
    <section className="border-t border-slate-100 bg-white">
      <div className="mx-auto grid w-full max-w-[1240px] gap-6 px-5 py-8 sm:grid-cols-2 lg:grid-cols-4 lg:gap-0 lg:px-8">
        {site.trust.map((item, index) => (
          <div
            key={item.title}
            className={`flex items-center gap-3.5 lg:px-6 ${
              index > 0 ? "lg:border-l lg:border-slate-100" : "lg:pl-0"
            }`}
          >
            <img
              src={`/brand/icone-${item.icon}.svg`}
              alt=""
              className="h-7 w-7 shrink-0"
              aria-hidden
            />
            <div>
              <p className="text-sm font-semibold text-ink">{item.title}</p>
              <p className="text-xs text-ink/55">{item.text}</p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
