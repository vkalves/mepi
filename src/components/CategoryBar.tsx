import { site } from "../data/site";
import { CategoryIcon } from "./icons";

export function CategoryBar() {
  return (
    <div className="border-y border-slate-100 bg-white">
      <div className="mx-auto flex w-full max-w-[1240px] items-center gap-2 overflow-x-auto px-5 py-3.5 lg:px-8 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
        {site.categories.map((category, index) => {
          const active = index === 0;
          return (
            <a
              key={category.label}
              href="/"
              aria-current={active ? "true" : undefined}
              className={`inline-flex shrink-0 items-center gap-2 rounded-full border px-4 py-2.5 text-[13px] font-medium transition ${
                active
                  ? "border-brand-500 bg-brand-500 text-white shadow-[0_8px_20px_-10px_rgba(0,170,255,0.9)]"
                  : "border-slate-200 bg-white text-ink/75 hover:border-brand-200 hover:text-brand-600"
              }`}
            >
              <CategoryIcon name={category.icon} className="h-4 w-4" />
              {category.label}
            </a>
          );
        })}
      </div>
    </div>
  );
}
