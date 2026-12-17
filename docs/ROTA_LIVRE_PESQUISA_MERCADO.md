# Rota Livre — pesquisa de mercado e estratégia de aquisição orgânica

Data da consulta: 17/12/2026. Levantamento qualitativo de páginas públicas dos fornecedores, não auditoria de uso real, tráfego, receita, participação de mercado ou SEO quantitativo. Recursos não mencionados nas fontes não são necessariamente inexistentes. Não foram usados dados de volume de palavras-chave.

## 1. Concorrência direta no Brasil

| Produto | Oferta divulgada | O que observar |
|---|---|---|
| [Amillan](https://amillan.com.br/road-trip) | Roteiro diário de carro/moto, IA, pedágios, combustível, postos e borracharias | Concorrente funcional muito próximo; avaliar experiência de planejamento em etapas e cobertura tarifária. |
| [Rota Plena](https://rotaplena.com.br/planejar/) | Paradas úteis, alimentação, pernoite, natureza e cultura, preferências de veículo, desvio e consumo | Referência brasileira para descoberta de pontos durante a viagem. |
| [WikiRota](https://www.wikirotas.com/) | Custos, pedágio, combustível, rotas com paradas, carro e moto, atuação em países da região; planos gratuitos/ pagos | Referência de maturidade em custos e páginas de ferramentas específicas. |
| [QualP](https://qualp.com.br/) | Distância, tempo, pedágios e combustível; API de roteamento | Benchmark de cobertura tarifária e potencial fornecedor comercial, mediante licença e custos. [API](https://docs.qualp.com.br/api). |
| [TrajetoFácil](https://www.trajetofacil.com.br/) | Custos rodoviários, múltiplas paradas, ida e volta, metodologia, guias de rotas e fontes | Referência direta em SEO editorial e transparência de metodologia. |
| [FiLog](https://filog.com.br/) | Roteirização com paradas, ida/volta e custos, incluindo carro, moto e caminhão | Referência para ferramentas de cálculo; foco também em logística. |
| [Viagem de Carro](https://viagemdecarro.com.br/) | Calculadora, rotas e paradas, ferramentas de combustível | Referência de conteúdo direcionado à intenção de busca. |

## 2. Referências internacionais

| Produto | Oferta divulgada | O que aprender |
|---|---|---|
| [Roadtrippers](https://roadtrippers.com/) | Descoberta de paradas, itinerário, estimativa de gasolina, IA Autopilot, orçamento por paradas | UX de planejamento de viagens rodoviárias. [Recursos](https://roadtrippers.com/about/features/). Cobertura brasileira não verificada. |
| [Wanderlog](https://wanderlog.com/) | Itinerários, mapa, otimização, orçamento e divisão de despesas | Viagens salvas, colaboração, orçamento e organização. |
| [Kurviger](https://kurviger.com/en) | Planejamento de motocicleta por estradas sinuosas, preferências e navegação | Rotas cênicas e funcionalidades dedicadas a motociclistas. |
| [ViaMichelin](https://www.viamichelin.com/routes) | Rotas, combustível e pedágios detalhados, foco europeu nas tarifas | Transparência dos custos e comparação de alternativas; cobertura brasileira não confirmada. |

## 3. Posicionamento recomendado

Não afirmar ser o único planejador nacional, nem prometer cobertura integral de tarifas. Nicho inicial: motociclistas e motoristas que precisam planejar abastecimento, autonomia, descanso, orçamento e horários antes de sair. A combinação de identificação de veículo com fontes, reserva/margem, orçamento gráfico, categorias de paradas, exportação PDF e uso sem login é um posicionamento a validar, não exclusividade comprovada.

Proposta: **Rota Livre — Planeje sua viagem de carro ou moto, da autonomia ao orçamento.**

Prioridades P0: homologar dados de pedágio/IA/rotas; documentar precisão e fonte; testes mobile e PDF; proteger APIs públicas; monitorar latência e custo. P1: catálogo de especificações verificado, preços ANP por posto, viagens salvas, ida/volta, comparação, duração/reordenação de paradas, POIs ao longo da rota. P2: GPX, offline, rotas cênicas, compartilhamento e colaboração. Valide com 10–20 usuários reais de cada segmento e meça criação de roteiro, exportação, retorno e problemas reportados. Não é estimativa de tamanho de mercado.

## 4. SEO — intenção de busca e conteúdo

| Consulta-alvo (hipótese, sem volume medido) | Destino sugerido | Situação |
|---|---|---|
| planejador de viagem de carro e moto | `/` | Implementado |
| como planejar uma viagem de carro ou moto | `/guia-planejamento` | Implementado |
| calcular combustível de viagem | Seção do guia; calculadora independente futura | Parcial |
| calcular autonomia de moto | Seção do guia; calculadora própria futura | Parcial |
| calcular pedágio da viagem | Seção do guia; ferramenta com cobertura verificada futura | Parcial |
| custo de viagem de carro / dividir despesas de viagem | Seção do guia; orçamento dedicado futuro | Parcial |
| roteiro de moto com paradas | Seção do guia; roteiro e pontos de interesse futuros | Parcial |
| custo Rio–São Paulo, São Paulo–Curitiba etc. | Páginas editoriais de rotas reais, apenas após verificar tarifas e datas | Pendente |

Não criar centenas de páginas de cidades/modelos geradas por IA sem informação original, nem meta keywords, avaliações fictícias, backlinks comprados, títulos enganosos ou páginas duplicadas. Use exemplos úteis, fontes e data de atualização, e link para o planejador.

## 5. Publicação técnica — etapa 4

- Home com H1 e descrição focados na intenção de busca, guia estático SSR com links e conteúdo, dados estruturados WebSite somente em produção habilitada, canonical absoluto e sitemap com duas páginas.
- Noindex por padrão; `/consultar-locais` e tutorial de instalação não entram no índice. `robots.txt` mantém páginas rastreáveis para que o noindex seja visto. Não confundir controle de indexação com controle de acesso.
- Sitemap/robots são gerados durante a configuração Vite, não devem ser versionados. `VITE_PUBLIC_SITE_URL=https://DOMINIO-REAL` e `VITE_SEO_INDEXABLE=true` somente no build de produção; modo preview/development é excluído. O middleware OG existente é preservado; identidade/descrição foram atualizadas, sem novo card visual.
- Após publicar: verifique HTTPS e redirecionamento do domínio alternativo, status 200, canonical único, robots meta correto, conteúdo no HTML inicial e sitemap. Configure proteção dos previews na Vercel. Envie sitemap no [Google Search Console](https://search.google.com/search-console), valide propriedade por DNS, inspecione as duas URLs, solicite indexação. Não é garantia de inclusão/posição.
- Meça [PageSpeed Insights](https://pagespeed.web.dev/) no domínio real (LCP, INP, CLS); acompanhe consultas, impressões, CTR e páginas indexadas no Search Console. Avalie carregamento do mapa sob demanda, fontes e scripts externos depois de medir, sem quebrar a ferramenta.
- Referências: [SEO JavaScript](https://developers.google.com/search/docs/crawling-indexing/javascript/javascript-seo-basics), [Sitemap](https://developers.google.com/search/docs/crawling-indexing/sitemaps/build-sitemap), [Noindex](https://developers.google.com/search/docs/crawling-indexing/block-indexing), [Requisitos técnicos](https://developers.google.com/search/docs/essentials/technical).

## 6. Homologação

Aplicar o ZIP incremental sobre a etapa 3 ou cumulativo sobre o ZIP original. Configurar domínio, executar build e conferir HTML com `curl -sS -H 'Accept: text/html' https://DOMINIO/` e o mesmo para `/guia-planejamento`, `/consultar-locais`, `/robots.txt`, `/sitemap.xml`. Verificar em janela anônima que o guia e os links funcionam. Confirmar que a home e o guia retornam `index,follow` somente em produção e `noindex,follow` em preview; canonical aponta para a página correta; `robots.txt` anuncia sitemap somente em produção; sitemap não lista páginas pessoais. Build SSR e implantação real não foram executados nesta análise por ausência de dependências instaladas e credenciais/domínio público. A análise não mede ranking, Core Web Vitals, tráfego ou conversão real.
