type IconProps = { className?: string };

const stroke = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.7,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
};

export function ArrowRightIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <path d="M4 12h15" />
      <path d="m13 6 6 6-6 6" />
    </svg>
  );
}

export function ChevronDownIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <path d="m6 9 6 6 6-6" />
    </svg>
  );
}

export function SearchIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <circle cx="11" cy="11" r="7" />
      <path d="m20 20-3.7-3.7" />
    </svg>
  );
}

export function MenuIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <path d="M4 7h16M4 12h16M4 17h16" />
    </svg>
  );
}

export function CloseIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <path d="M6 6l12 12M18 6 6 18" />
    </svg>
  );
}

export function LockIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <rect x="5" y="10" width="14" height="10" rx="2.2" />
      <path d="M8 10V8a4 4 0 0 1 8 0v2" />
      <path d="M12 14v2" />
    </svg>
  );
}

export function ShieldIcon({ className }: IconProps) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      <path d="M12 3 4.5 6v5.2c0 5 3.2 8.5 7.5 10.8 4.3-2.3 7.5-5.8 7.5-10.8V6L12 3Z" />
    </svg>
  );
}

const categoryPaths: Record<string, React.ReactNode> = {
  grid: (
    <>
      <rect x="3" y="3" width="7" height="7" rx="1.6" />
      <rect x="14" y="3" width="7" height="7" rx="1.6" />
      <rect x="3" y="14" width="7" height="7" rx="1.6" />
      <rect x="14" y="14" width="7" height="7" rx="1.6" />
    </>
  ),
  lingerie: (
    <>
      <path d="M3 8c0 3.6 2 6.2 4.5 6.2S12 11.6 12 8" />
      <path d="M12 8c0 3.6 2 6.2 4.5 6.2S21 11.6 21 8" />
      <path d="M12 8v6" />
    </>
  ),
  flame: (
    <path d="M12 2.5s4.5 4.2 4.5 8.5a4.5 4.5 0 1 1-9 0c0-1.6.7-3 1.6-4.2.2 1.4.8 2.3 1.7 2.8C11 7.3 12 4.6 12 2.5Z" />
  ),
  dumbbell: (
    <>
      <path d="M6.5 8v8M4 10v4M17.5 8v8M20 10v4" />
      <path d="M6.5 12h11" />
    </>
  ),
  mask: (
    <>
      <path d="M4 7c2.5 1.2 5.5 1.2 8 0 2.5 1.2 5.5 1.2 8 0v5a8 8 0 0 1-16 0V7Z" />
      <path d="M8.5 11.5h.01M15.5 11.5h.01" />
    </>
  ),
  heart: (
    <path d="M12 20s-7-4.3-7-9a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 4.7-7 9-7 9Z" />
  ),
  lips: (
    <>
      <path d="M3.5 11.5c2.2-2.8 5.3-4.2 8.5-4.2s6.3 1.4 8.5 4.2c-2.2 4-5.3 6-8.5 6s-6.3-2-8.5-6Z" />
      <path d="M6 11.5h12" />
    </>
  ),
  camera: (
    <>
      <path d="M4 8h3l1.5-2h7L17 8h3a1 1 0 0 1 1 1v9a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1V9a1 1 0 0 1 1-1Z" />
      <circle cx="12" cy="13.5" r="3.2" />
    </>
  ),
};

export function CategoryIcon({ name, className }: { name: string; className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} {...stroke} aria-hidden>
      {categoryPaths[name] ?? categoryPaths.grid}
    </svg>
  );
}
