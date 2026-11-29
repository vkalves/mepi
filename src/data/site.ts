export type NavItem = { label: string; href: string; hasChildren?: boolean };
export type CategoryItem = { label: string; icon: string };
export type TrustItem = { icon: string; title: string; text: string };

export const site = {
  brand: "mepriv",
  tagline: "Seu mundo exclusivo começa aqui.",
  description:
    "Descubra criadores incríveis e tenha acesso a conteúdos privados, do jeito que você gosta.",

  nav: [
    { label: "Início", href: "/" },
    { label: "Criadores", href: "/" },
    { label: "Categorias", href: "/", hasChildren: true },
    { label: "Sobre", href: "/" },
  ] as NavItem[],

  categories: [
    { label: "Todas", icon: "grid" },
    { label: "Lingerie", icon: "lingerie" },
    { label: "Nude", icon: "flame" },
    { label: "Fitness", icon: "dumbbell" },
    { label: "Cosplay", icon: "mask" },
    { label: "Adulto", icon: "heart" },
    { label: "Sensual", icon: "lips" },
    { label: "Lifestyle", icon: "camera" },
  ] as CategoryItem[],

  trust: [
    {
      icon: "privacidade",
      title: "Privacidade garantida",
      text: "Seus dados sempre protegidos.",
    },
    {
      icon: "acesso",
      title: "Acesso instantâneo",
      text: "Assine e aproveite na hora.",
    },
    {
      icon: "pagamento",
      title: "Pagamentos seguros",
      text: "Diversas formas de pagamento.",
    },
    {
      icon: "suporte",
      title: "Suporte dedicado",
      text: "Estamos aqui para ajudar.",
    },
  ] as TrustItem[],

  footerLinks: [
    { label: "Termos de uso", href: "/" },
    { label: "Privacidade", href: "/" },
    { label: "Ajuda", href: "/" },
    { label: "Contato", href: "/" },
  ],
};
