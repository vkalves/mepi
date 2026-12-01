import type {
  DashboardViewKey,
  PeriodKey,
  PlatformKey,
  RevenueSummary,
} from "./types";

export const PERIOD_DATA: Record<
  PeriodKey,
  {
    label: string;
    gross: number;
    net: number;
    subscriptions: number;
    ticket: number;
    trend: number;
    values: number[];
    labels: string[];
  }
> = {
  "7d": {
    label: "Últimos 7 dias",
    gross: 42860,
    net: 33020,
    subscriptions: 1142,
    ticket: 37.53,
    trend: 7.8,
    values: [4200, 5350, 4880, 6720, 5980, 7420, 8310],
    labels: ["12 set", "13 set", "14 set", "15 set", "16 set", "17 set", "18 set"],
  },
  "30d": {
    label: "Últimos 30 dias",
    gross: 184760,
    net: 142540,
    subscriptions: 4862,
    ticket: 38.01,
    trend: 18.4,
    values: [18600, 21400, 20300, 26600, 25100, 32400, 40360],
    labels: ["20 ago", "25 ago", "30 ago", "04 set", "09 set", "14 set", "18 set"],
  },
  "90d": {
    label: "Últimos 90 dias",
    gross: 511320,
    net: 394100,
    subscriptions: 13412,
    ticket: 38.12,
    trend: 21.6,
    values: [52400, 61700, 58900, 72400, 78900, 86100, 100920],
    labels: ["jun", "01 jul", "15 jul", "01 ago", "15 ago", "01 set", "18 set"],
  },
  year: {
    label: "Este ano",
    gross: 1825640,
    net: 1405730,
    subscriptions: 46980,
    ticket: 38.86,
    trend: 34.9,
    values: [142000, 198500, 221300, 267400, 286700, 321200, 388540],
    labels: ["mar", "abr", "mai", "jun", "jul", "ago", "set"],
  },
};

export const PLATFORM_INFO: Record<
  PlatformKey,
  {
    label: string;
    shortCode: string;
    share: number;
    netFactor: number;
    trendOffset: number;
    color: string;
    monthlyGoal: number;
    metaProgress: number;
    trendLabel: string;
    activeMetaText: string;
  }
> = {
  all: {
    label: "Todas",
    shortCode: "ALL",
    share: 1,
    netFactor: 1,
    trendOffset: 0,
    color: "#00AAFF",
    monthlyGoal: 260000,
    metaProgress: 71,
    trendLabel: "18,4%",
    activeMetaText: "4.862 assinaturas consolidadas",
  },
  onlyfans: {
    label: "OnlyFans",
    shortCode: "OF",
    share: 0.48,
    netFactor: 0.8,
    trendOffset: 2.8,
    color: "#00AAFF",
    monthlyGoal: 114000,
    metaProgress: 78,
    trendLabel: "21,2%",
    activeMetaText: "2.280 assinaturas ativas",
  },
  privacy: {
    label: "Privacy",
    shortCode: "PR",
    share: 0.35,
    netFactor: 0.8,
    trendOffset: -3.6,
    color: "#17212D",
    monthlyGoal: 94000,
    metaProgress: 69,
    trendLabel: "14,8%",
    activeMetaText: "1.694 assinaturas ativas",
  },
  telegram: {
    label: "Telegram",
    shortCode: "TG",
    share: 0.17,
    netFactor: 0.96,
    trendOffset: -1.3,
    color: "#67C8FF",
    monthlyGoal: 52000,
    metaProgress: 60,
    trendLabel: "17,1%",
    activeMetaText: "888 compradores no período",
  },
};

export const VIEW_COPY: Record<DashboardViewKey, { title: string; subtitle: string }> = {
  overview: {
    title: "Visão geral",
    subtitle: "Acompanhe o desempenho consolidado da operação mepriv.",
  },
  platforms: {
    title: "Plataformas",
    subtitle: "Compare receita, participação e avanço das metas por canal.",
  },
  creators: {
    title: "Criadoras",
    subtitle: "Veja o desempenho individual e o crescimento no período selecionado.",
  },
  reports: {
    title: "Relatórios",
    subtitle: "Consulte e exporte as movimentações consolidadas da operação.",
  },
  goals: {
    title: "Metas",
    subtitle: "Ajuste a meta mensal e acompanhe o ritmo projetado da agência.",
  },
  tracking: {
    title: "Leads e localização",
    subtitle: "Acompanhe visitas, origem por país e conversões das páginas ativas.",
  },
  approvals: {
    title: "Aprovações e acessos",
    subtitle: "Gerencie cadastros pendentes e libere o acesso ao painel administrativo.",
  },
};

export interface CreatorRow {
  rank: string;
  initials: string;
  name: string;
  handle: string;
  baseRevenue30d: number;
  growth: string;
  subscribers: number;
  mainPlatform: Exclude<PlatformKey, "all">;
}

export const CREATORS_LIST: CreatorRow[] = [
  {
    rank: "01",
    initials: "LA",
    name: "Luna A.",
    handle: "@luna.exclusiva",
    baseRevenue30d: 46820,
    growth: "24,6%",
    subscribers: 1290,
    mainPlatform: "onlyfans",
  },
  {
    rank: "02",
    initials: "MR",
    name: "Maya R.",
    handle: "@mayarossi",
    baseRevenue30d: 39540,
    growth: "18,1%",
    subscribers: 1084,
    mainPlatform: "privacy",
  },
  {
    rank: "03",
    initials: "NV",
    name: "Nina V.",
    handle: "@ninavip",
    baseRevenue30d: 32960,
    growth: "15,7%",
    subscribers: 876,
    mainPlatform: "onlyfans",
  },
  {
    rank: "04",
    initials: "BM",
    name: "Bella M.",
    handle: "@bellam",
    baseRevenue30d: 28740,
    growth: "11,3%",
    subscribers: 742,
    mainPlatform: "telegram",
  },
];

export interface TransactionRow {
  id: string;
  date: string;
  platform: Exclude<PlatformKey, "all">;
  platformLabel: string;
  origin: string;
  gross: number;
  net: number;
  status: string;
}

export const TRANSACTIONS_LIST: TransactionRow[] = [
  {
    id: "tx-1",
    date: "18/09/2026",
    platform: "onlyfans",
    platformLabel: "OnlyFans",
    origin: "Assinaturas",
    gross: 8640,
    net: 6912,
    status: "Confirmado",
  },
  {
    id: "tx-2",
    date: "18/09/2026",
    platform: "privacy",
    platformLabel: "Privacy",
    origin: "Conteúdo avulso",
    gross: 5420,
    net: 4336,
    status: "Confirmado",
  },
  {
    id: "tx-3",
    date: "17/09/2026",
    platform: "telegram",
    platformLabel: "Telegram",
    origin: "Oferta direta",
    gross: 3780,
    net: 3629,
    status: "Confirmado",
  },
  {
    id: "tx-4",
    date: "17/09/2026",
    platform: "onlyfans",
    platformLabel: "OnlyFans",
    origin: "Mensagens pagas",
    gross: 4910,
    net: 3928,
    status: "Confirmado",
  },
  {
    id: "tx-5",
    date: "16/09/2026",
    platform: "privacy",
    platformLabel: "Privacy",
    origin: "Assinaturas",
    gross: 4180,
    net: 3344,
    status: "Confirmado",
  },
  {
    id: "tx-6",
    date: "15/09/2026",
    platform: "telegram",
    platformLabel: "Telegram",
    origin: " Canal VIP + Chamada",
    gross: 3190,
    net: 3062,
    status: "Confirmado",
  },
];

export interface TrackingVisitorRow {
  visitorId: string;
  city: string;
  region: string;
  countryCode: string;
  countryName: string;
  locale: string;
  origin: string;
  lastSeen: string;
  views: number;
  clicks: number;
}

export const TRACKING_SITES = [
  { slug: "all", name: "Todas as páginas ativas", path: "/" },
  { slug: "biancay", name: "Bianca Y.", path: "/biancay" },
  { slug: "biancarossi", name: "Bianca Rossi", path: "/biancarossi" },
];

export const TRACKING_VISITORS: TrackingVisitorRow[] = [
  {
    visitorId: "a94f82c1-7d12",
    city: "São Paulo",
    region: "SP",
    countryCode: "BR",
    countryName: "Brasil",
    locale: "Português",
    origin: "instagram.com · bio · stories",
    lastSeen: "Hoje, 21:38",
    views: 3,
    clicks: 2,
  },
  {
    visitorId: "c18e30b4-9a44",
    city: "Miami",
    region: "FL",
    countryCode: "US",
    countryName: "Estados Unidos",
    locale: "Inglês",
    origin: "x.com · social · vip",
    lastSeen: "Hoje, 21:24",
    views: 2,
    clicks: 1,
  },
  {
    visitorId: "f73d19a0-3c09",
    city: "Rio de Janeiro",
    region: "RJ",
    countryCode: "BR",
    countryName: "Brasil",
    locale: "Português",
    origin: "t.me · direto",
    lastSeen: "Hoje, 20:57",
    views: 1,
    clicks: 1,
  },
  {
    visitorId: "b51c64e8-2e77",
    city: "Lisboa",
    region: "LX",
    countryCode: "PT",
    countryName: "Portugal",
    locale: "Português",
    origin: "instagram.com · reels",
    lastSeen: "Hoje, 20:19",
    views: 2,
    clicks: 1,
  },
  {
    visitorId: "d09a47f2-8b51",
    city: "Madrid",
    region: "MD",
    countryCode: "ES",
    countryName: "Espanha",
    locale: "Espanhol",
    origin: "tiktok.com · perfil",
    lastSeen: "Hoje, 19:46",
    views: 1,
    clicks: 0,
  },
  {
    visitorId: "e62b91c5-4f18",
    city: "Curitiba",
    region: "PR",
    countryCode: "BR",
    countryName: "Brasil",
    locale: "Português",
    origin: "Direto / não informado",
    lastSeen: "Hoje, 19:11",
    views: 4,
    clicks: 2,
  },
  {
    visitorId: "98bc12d7-6a03",
    city: "Londres",
    region: "ENG",
    countryCode: "GB",
    countryName: "Reino Unido",
    locale: "Inglês",
    origin: "x.com · post",
    lastSeen: "Hoje, 18:35",
    views: 1,
    clicks: 1,
  },
];

const brlFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  maximumFractionDigits: 0,
});

const brlDecimalFormatter = new Intl.NumberFormat("pt-BR", {
  style: "currency",
  currency: "BRL",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const intFormatter = new Intl.NumberFormat("pt-BR", {
  maximumFractionDigits: 0,
});

export function formatBrl(value: number): string {
  return brlFormatter.format(value);
}

export function formatBrlDecimal(value: number): string {
  return brlDecimalFormatter.format(value);
}

export function formatInt(value: number): string {
  return intFormatter.format(value);
}

export function formatCompactBrl(value: number): string {
  if (value >= 1_000_000) {
    return `R$ ${(value / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 2 })} mi`;
  }
  return `R$ ${(value / 1000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}k`;
}

export function formatPercent(value: number): string {
  return `${value.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%`;
}

export function getRevenueSummary(
  period: PeriodKey,
  platform: PlatformKey
): RevenueSummary {
  const base = PERIOD_DATA[period];
  const info = PLATFORM_INFO[platform];
  const platformKeys = Object.keys(PLATFORM_INFO) as PlatformKey[];
  const platformIdx = platformKeys.indexOf(platform);

  const gross = Math.round(base.gross * info.share);
  const net = platform === "all" ? base.net : Math.round(gross * info.netFactor);
  const subscriptions = Math.max(1, Math.round(base.subscriptions * info.share));
  const ticket = gross / subscriptions;
  const trend = Math.max(0, base.trend + info.trendOffset);
  const values = base.values.map((val, idx) => {
    if (platform === "all") return val;
    const rhythm = 0.94 + ((idx + platformIdx) % 3) * 0.035;
    return Math.round(val * info.share * rhythm);
  });

  return {
    gross,
    net,
    subscriptions,
    ticket,
    trend,
    values,
    labels: base.labels,
    platformLabel: info.label,
  };
}

export function exportTransactionsCsv(
  rows: TransactionRow[],
  period: PeriodKey,
  platform: PlatformKey
): void {
  const headers = ["Data", "Plataforma", "Origem", "Bruto", "Líquido", "Status"];
  const bodyRows = rows.map((row) => [
    row.date,
    row.platformLabel,
    row.origin.trim(),
    formatBrl(row.gross),
    formatBrl(row.net),
    row.status,
  ]);

  const csv = [headers, ...bodyRows]
    .map((line) => line.map((cell) => `"${cell.replace(/"/g, '""')}"`).join(";"))
    .join("\n");

  const blob = new Blob(["\ufeff", csv], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `mepriv-relatorio-${period}-${platform}.csv`;
  anchor.click();
  URL.revokeObjectURL(url);
}
