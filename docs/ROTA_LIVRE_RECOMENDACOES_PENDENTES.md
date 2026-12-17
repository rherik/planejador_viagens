# Rota Livre — recomendações pendentes e plano de evolução

**Data da revisão:** 17/12/2026. **Base:** projeto revisado na primeira auditoria, derivado do snapshot `4e4fa48132399cd050adfb87c3a046d7905eea69`.

## 1. O que esta entrega já contempla

- Extração dos hooks de preferências, rotas, custos/horários, recomendações e extras; componentes de paradas, orçamento e sugestões de veículo.
- Tags independentes por parada (pernoite, abastecimento, comida, atenção), múltipla seleção, filtros e persistência local. Paradas manuais antigas começam sem tags; o sistema não presume seu propósito. Origem/destino são protegidos.
- Orçamento por grupo: combustível, pedágios, hospedagem, alimentação, estacionamento, passeios e outras despesas. Total conhecido, divisão por viajante e valores faltantes explícitos; cores e exportação no PDF. Valores de combustível/pedágios podem ser substituídos manualmente apenas no orçamento. Hospedagem usa a mesma entrada da personalização anterior. O orçamento é da viagem atual no navegador; não há histórico de viagens nesta fase.
- Busca local por nomes e aliases (regex com fronteiras de palavras, normalização, distância de edição e números exatos). Sugestão é confirmada pelo usuário; não é comprovação de ficha técnica. O catálogo inicial de nomes não é nacional/exaustivo. A pesquisa de especificações existentes continua com Groq/Gemini e validação de ano, classe, combustível e fonte.
- Catálogo de especificações documentadas consultado antes do rate limiter da IA; permanece sem especificações inventadas. Corrigido o envio da reserva ausente à IA (campo opcional em vez de NaN).

## 2. Backlog priorizado

| Prioridade | Item | Critério de aceitação |
|---|---|---|
| P0 | Homologação e CI | `npm ci`, typecheck, lint, testes, build e E2E em desktop/mobile; bloquear regressões na PR. Validar PDF real, fontes, cores, links e paginação. |
| P0 | Pedágios nacionais | Importar bases autorizadas, cruzar rota real, diferenciar preço desconhecido de zero, classe, sentido, data de vigência e free flow. |
| P0 | Disponibilidade e proteção da IA | Cache persistente, limites distribuídos, métricas, degradação sem IA; testar 429/5xx/timeout/JSON inválido. |
| P0 | Privacidade e segurança | Política de dados e localização, minimização de logs, segredos exclusivamente no servidor, limites de uso, auditoria de dependências, exclusão dos dados salvos. |
| P0 | Revisar serviços externos | Quotas, políticas, atribuição e disponibilidade de OSRM, geocodificação, mapas e meteorologia. Evitar serviço público gratuito como única infraestrutura de produção. |
| P1 | Minhas viagens | Salvar, nomear, duplicar, excluir e reabrir viagens localmente, com versão de schema e isolamento de orçamento/tags por viagem. |
| P1 | Ida e volta | Datas, paradas, orçamento e geometria independentes em cada sentido, com consolidação sem duplicação. |
| P1 | Comparação de rotas | Distância, tempo, combustível, pedágios com indicação de cobertura; escolha explícita e atualização de todos os painéis. |
| P1 | Duração e reordenação de paradas | Arrastar/reordenar e informar duração em minutos; atualizar OSRM, chegada, clima e PDF. Tags nesta entrega são classificações, não durações automáticas. |
| P1 | Pontos de interesse | Postos, hotéis, restaurantes, hospitais, oficinas e atrações ao longo da geometria; distinguir distância em linha reta, acesso e desvio rodoviário. |
| P1 | UX mobile/acessibilidade | Testar teclado, leitores de tela, contraste, foco, mapa e formulários em 360–430 px. Substituir bloqueios globais por carregamentos locais quando seguro. |
| P1 | Ficha técnica e identidade veicular | Alimentar catálogo verificado por marca/modelo/versão/ano/combustível a partir de fontes autorizadas; armazenar fonte de cada campo, validade e revisão. |
| P2 | Modo viagem offline | PWA com itinerário, endereços, horários e orçamento offline; não prometer navegação offline sem dados autorizados. |
| P2 | Compartilhamento e exportação | Exportar/importar JSON versionado e GPX; links compartilháveis com consentimento e sem coordenadas privadas por padrão. PDF já existe. |
| P2 | Clima por hora de passagem | ETA por trecho e paradas; janelas de descanso/pernoite e fuso; apresentar data/horário e incerteza. |
| P2 | Enxugar dependências | Auditar importações dinâmicas, plugins Vite, wrappers, componentes e integrações residuais de auth/preview/multiplayer. Remover uma a uma com build/CI verdes. |

## 3. Pedágios: proposta técnica

O Google Routes API oferece `computeRoutes` com `extraComputations: ["TOLLS"]`, máscara `routes.travelAdvisory.tollInfo` e, quando desejado, informação por trecho. O preço pode não estar disponível; não substitua desconhecido por zero. A cobrança por consulta com pedágio é superior à consulta básica. A documentação Routes Preferred lista Brasil com cobertura nacional, mas isso não garante tarifa de cada praça ou categoria na API padrão. Testar rotas reais e classes. Waze Deep Links abre navegação, não fornece API pública de tarifas.

**Restrição relevante:** os termos do Google Routes proíbem seu conteúdo em conjunto com mapa não Google; também há limitações de armazenamento e exportação. Não cruzar silenciosamente conteúdo Google com Leaflet/OSRM nem copiá-lo para o PDF sem validação contratual. Não extrair dados do aplicativo Waze por endpoints privados/scraping.

**Recomendação:** manter OSRM/Leaflet e montar catálogo próprio com dados licenciados (ANTT, agências estaduais, concessionárias). Criar ETL diário versionado com IDs, coordenadas, rodovia, km, sentido, concessionária, tarifa por classe/eixo, isenção, free flow, período de vigência, URL e data da coleta. Guardar histórico para auditoria. PostGIS: GiST em geometria; pré-filtro ST_DWithin em geography, depois validar sentido, segmento e cruzamento efetivo; não assumir que uma praça próxima está no trajeto. Diferenciar rota completa, cobertura parcial e desconhecida; permitir valor manual no orçamento. Integrar Google somente em experiência e condições autorizadas, com chave restrita ao servidor e orçamento de chamadas.

Fontes:
- https://developers.google.com/maps/documentation/routes/calculate_toll_fees?hl=pt-br
- https://developers.google.com/maps/documentation/routes/coverage
- https://developers.google.com/maps/documentation/routes_preferred/calculate_toll_fees
- https://developers.google.com/maps/documentation/routes/policies
- https://cloud.google.com/maps-platform/terms/maps-service-terms
- https://developers.google.com/waze/deeplinks
- https://dados.antt.gov.br/

## 4. Alta disponibilidade de IA

### Estado verificado no código

- `vehicle-fuel-research.server.ts`: Groq GPT-OSS 20B/120B com browser_search e fallback Gemini com grounding; orçamento total de pesquisa de 24 segundos. Conferir disponibilidade/modelos autorizados e termos de grounding na conta real.
- `vehicle-fuel-ai.server.ts`: cache de 6 h de veículos e 30 min de combustível, limitado a 40 chaves por instância, deduplicação em voo e limite de 8 pesquisas/minuto por instância. O catálogo documentado é consultado antes do limitador nesta entrega.
- `itinerary.server.ts`: limite de 5 recálculos/minuto por instância; Groq -> Gemini; fallback local apenas em desenvolvimento. Limites não são por usuário nem distribuídos, não constituem proteção global e podem bloquear usuários legítimos de uma instância concorrida.
- `use-route-fuel-price.ts`: consulta automática após estabilidade de 800 ms. Isso pode gerar custo em cada rota nova; tornar opt-in ou servir primeiro dados estruturados/cached.
- Validação de schema e fontes não prova que a IA leu a página correta nem garante a autenticidade da especificação. Revisão humana/ETL confiável é necessária para promover dados ao catálogo.

### Arquitetura proposta

1. Nomes/aliases locais e catálogo documentado: resposta sem LLM. Para dados técnicos, identidade composta por marca/modelo/versão/ano/combustível/classe; nunca usar aproximação para valores numéricos.
2. PostgreSQL como catálogo persistente; Redis/serviço KV distribuído para cache de pesquisas permitidas, locks single-flight com TTL e limite por sessão/usuário + IP no edge. Seguir licenças/termos dos dados pesquisados; não persistir conteúdo que não possa ser armazenado.
3. Roteamento por tarefa: identidade/estrutura simples com algoritmo local; pesquisa de especificações só em cache miss, com fonte real; organização opcional por IA. Groq e Gemini como provedores independentes, e OpenAI com ferramenta de busca como possível terceiro provedor após prova de conceito de custo e grounding. Ollama não substitui busca web e exige infraestrutura redundante, não apenas notebook.
4. Timeout global e por chamada, circuito aberto após falhas repetidas, backoff exponencial com jitter somente em falhas transitórias e respeito ao Retry-After. Não repetir 401/403 ou quota/esgotamento financeiro no mesmo provedor. Limitar concorrência e fila para prevenir avalanche. Registrar status/latência/uso/custo, sem chaves e sem dados precisos de viagem desnecessários.
5. Degradação: sem IA, manter cadastro manual de veículo, rota, tags, custos, orçamento e PDF quando os dados básicos estiverem completos. Não inventar reserva ou consumo. Não exibir erro como se fosse indisponibilidade de todo o produto.
6. SLO inicial proposto: núcleo sem IA 99,9% mensal (objetivo a medir, não SLA contratado); autocomplete local p95 <100 ms; pesquisa com deadline de 24 s e taxa de sucesso observada por provedor. Testar concorrência e falha total de provedores.

### Dimensionamento ilustrativo

Para 1.000 usuários/dia, com 1 pesquisa de veículo por usuário e cache hit de 80%, são 200 consultas de veículo/dia ao provedor (mais retries/fallback). Preços e itinerário são cargas separadas. Meça tráfego real e tokens, não confie em quotas gratuitas como SLA. Defina limite diário/mensal e alertas. Não distribuir chaves para contornar quotas.

Fontes: https://console.groq.com/docs/models ; https://developers.openai.com/api/docs/guides/rate-limits ; https://developers.openai.com/api/docs/guides/production-best-practices ; https://docs.cloud.google.com/gemini/platform/models/tools/grounding/grounding-with-google-search?hl=en .

## 5. QA desta entrega

Verificações executadas: 38 testes unitários (incluindo novas regras e regressões), 1 teste de imports locais, 142 arquivos analisados sintaticamente antes da última adição de teste ao arquivo existente, e typecheck estrito das novas bibliotecas puras. As dependências externas não foram instaladas por completo neste ambiente (`npm ci` excedeu o limite de execução e apresentou alerta de peer dependency); build, typecheck integral, lint, PDF real, browser e endpoints reais não foram homologados. Os testes novos de PDF e navegador foram incluídos para execução local. Não há certificação de produção.

Aplicação: extrair o pacote cumulativo sobre o snapshot original ou sobre a primeira revisão, em uma branch limpa. O package.json sofreu apenas acréscimo de teste; não há nova dependência nem mudança de lockfile. Rodar Node 22, `npm ci`, `npm run typecheck`, `npm test`, `npm run lint`, `npm run build`, `npm run dev`; em outro terminal `npx playwright install chromium` e `QA_BASE_URL=http://127.0.0.1:8080 node --test src/components/trip-frontend.browser.test.mjs src/components/trip-route-map.browser.test.mjs`. Verificar manualmente alteração de tags, filtros, reload, orçamento parcial, zeros, valores substituídos, 2 viajantes, categorias no PDF, erro dos provedores, e buscas com erros ortográficos.
