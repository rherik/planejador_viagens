const origin = import.meta.env.VITE_PUBLIC_SITE_URL ?? "";
const indexable = import.meta.env.VITE_SEO_INDEXABLE === "true" && Boolean(origin);

export const HOME_TITLE = "Rota Livre | Planejador de viagem de carro e moto";
export const HOME_DESCRIPTION = "Planeje viagens de carro e moto no Brasil: estime combustível, pedágios conhecidos, autonomia, paradas e orçamento. Organize o roteiro e exporte em PDF.";

export function publicPageHead(path: "/" | "/guia-planejamento", title: string, description: string) {
  return {
    meta: [
      { title },
      { name: "description", content: description },
      { name: "robots", content: indexable ? "index,follow" : "noindex,follow" },
    ],
    links: indexable ? [{ rel: "canonical", href: `${origin}${path}` }] : [],
  };
}

export function websiteStructuredData(): string | null {
  if (!indexable) return null;
  return JSON.stringify({
    "@context": "https://schema.org",
    "@type": "WebSite",
    name: "Rota Livre",
    url: `${origin}/`,
    inLanguage: "pt-BR",
    description: HOME_DESCRIPTION,
  }).replace(/</g, "\\u003c");
}
