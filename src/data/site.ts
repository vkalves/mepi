/**
 * Dados centrais do site.
 * Tudo que é "conteúdo de marca" fica aqui para facilitar a troca.
 */
export const site = {
  brand: "MEPI",
  tagline: "Site institucional",
  description:
    "O novo site do MEPI está em desenvolvimento. Em breve você encontrará aqui quem somos, o que fazemos e como falar com a gente.",

  contact: {
    email: "",
    phone: "",
    whatsapp: "",
    address: "",
  },

  social: {
    instagram: "",
    linkedin: "",
    youtube: "",
  },

  nav: [
    { label: "Início", href: "/" },
    { label: "Sobre", href: "/sobre" },
    { label: "Serviços", href: "/servicos" },
    { label: "Contato", href: "/contato" },
  ],
} as const;
