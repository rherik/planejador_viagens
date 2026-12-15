# Planejador de viagens com localização e Vercel — Plano de implementação

> **Execução:** inline, autorizada pelo usuário em continuidade da branch `feature/ai-itinerary-pdf`.

**Objetivo:** substituir a rota fixa por um planejamento configurável, usar localização do navegador com consentimento, recomendar destinos próximos e fornecer um tutorial de implantação na Vercel.

**Arquitetura:** manter o app TanStack Start e suas funções server-side; salvar preferências não sensíveis em `localStorage`; geocodificar somente buscas manuais e chamar o serviço de rota mediante ação ou atualização significativa da localização. A interface usa uma superfície Explore, com assistente inicial e resumo editável persistente no navbar.

**Stack:** React, TanStack Start, Vite/Nitro Vercel, TypeScript, Zod, Leaflet, Node test runner.

**Referência visual:** inspiração de alto nível na área “Top Destinations” e seções seguintes do Figma fornecido; não copiar layout proprietário. A página Figma foi bloqueada para esta sessão, então usar a indicação textual do usuário e preservar tokens existentes.

## Decisões e limites

- Solicitar geolocalização somente após ação clara do usuário; quando ativada, usar `watchPosition` e permitir desligar. Sem permissão, manter entrada manual.
- Não persistir coordenadas GPS precisas; persistir apenas a preferência de usar localização do dispositivo. Localização manual e veículo ficam no navegador local.
- Não chamar geocodificação reversa periodicamente. Busca manual é acionada por botão, sem autocomplete, com cache local e atribuição OpenStreetMap.
- Recomendações usam catálogo curado de destinos brasileiros e matriz de distância rodoviária; mostrar distância/tempo como estimativas e não inventar dados de pedágio.
- Catálogo de pedágios cobre somente o trecho Rio–Brasília/BR-040. Em outras rotas, indicar pedágios/tarifas desconhecidos e excluí-los do total em vez de mostrar R$ 0.
- Roteamento OSRM configurável por variável server-side, inicialmente apontando para o demo público; tratar como best-effort e deixar o tutorial avisar que não há SLA.
- A chave Groq permanece server-side. `localhost:3002` é fallback apenas em desenvolvimento local; nunca tentar acessar a máquina pessoal a partir da implantação Vercel.
- Nenhum deploy, criação de repositório ou push será feito: o usuário pediu o tutorial, não a publicação por nós.

## Tarefas

### 1. Domínio e RED-GREEN de perfil, ETA e recomendações

**Arquivos:** criar `src/lib/trip-preferences.ts` e `src/lib/trip-preferences.test.ts`; alterar `src/lib/route-costs.ts` e seus testes.

- [ ] Escrever testes para origem/destino, veículo, janela diurna, cálculo de duração mínima e aumento de duração sem reduzir a estimativa mínima.
- [ ] Escrever testes para recomendação ordenada pela distância rodoviária, limite de destinos e estados sem rota.
- [ ] Escrever testes assegurando que tarifas ausentes permaneçam desconhecidas e não sejam somadas como zero.
- [ ] Executar os testes e confirmar falha por comportamento ausente.
- [ ] Implementar funções puras de validação, estimativa horária e ranking; manter as tarifas BR-040 somente quando a rota corresponder ao catálogo suportado.
- [ ] Reexecutar os testes focalizados e confirmar aprovação.

### 2. Geocodificação/roteamento server-side seguro

**Arquivos:** criar `src/lib/route-service.server.ts`, `src/lib/route-service.ts`, `src/lib/route-service-contract.ts` e testes; atualizar o allowlist em `scripts/server-env.mjs` somente para configuração não pública do provedor, se necessária.

- [ ] Testar respostas válidas, resultados vazios, HTTP de erro, timeout, coordenadas inválidas e cache/rate limit com `fetch` simulado.
- [ ] Executar os testes primeiro e confirmar RED.
- [ ] Criar funções TanStack Start validadas com Zod: busca explícita de localidade, rota entre coordenadas e matriz de recomendações.
- [ ] Usar cache e limite de requisições; enviar User-Agent identificando o app ao Nominatim; exibir atribuição OSM. Nunca geocodificar automaticamente a cada atualização GPS.
- [ ] Validar limites e resposta do OSRM; converter metros/segundos; nunca registrar coordenadas, chaves ou corpos brutos.
- [ ] Reexecutar testes e confirmar GREEN.

### 3. Preferências, localização e navbar

**Arquivos:** criar `src/components/trip-setup-dialog.tsx`, `src/components/trip-navbar.tsx` e testes de helpers; integrar em `src/components/trip-app.tsx`.

- [ ] Adicionar primeiro acesso guiado: origem (localização atual ou busca manual), destino, veículo, data/hora de partida, preferência diurna e duração planejada.
- [ ] Adicionar persistência versionada em `localStorage`; ignorar coordenadas GPS em armazenamento persistente.
- [ ] Adicionar controle de consentimento para atualização contínua via `watchPosition`, tratamento de recusa/indisponibilidade e seleção manual que desativa a localização automática.
- [ ] Atualizar o resumo do navbar e reabrir o assistente para editar; tornar o mesmo fluxo utilizável em tela estreita.
- [ ] Recalcular rota ao selecionar origem/destino; ao receber atualização GPS, atualizar sugestões e atualizar rota apenas após deslocamento significativo, com debounce.

### 4. Destinos e visual Explore

**Arquivos:** criar `src/data/destinations.ts` e `src/components/destination-recommendations.tsx`; alterar `TripMap` para desenhar geometria OSRM e origem/destino.

- [ ] Criar catálogo pequeno, com coordenadas e categorias verificadas, cobrindo regiões brasileiras.
- [ ] Exibir cards “Destinos para você” ordenados por tempo/distância estimados, veículo e preferência diurna; permitir escolher card e preencher destino.
- [ ] Usar arte SVG/geométrica local se não houver imagem licenciada no projeto; não copiar os componentes exatos do Figma, não incluir subscription ou oferta de agência.
- [ ] Manter aviso quando o serviço de rota estiver indisponível e não desenhar segmentos retos como estrada real.

### 5. Custos, IA, PDF e fallback

**Arquivos:** atualizar `src/lib/route-costs.ts`, `src/lib/itinerary-contract.ts`, `src/lib/itinerary-ai-core.ts`, `src/lib/itinerary.server.ts`, `src/lib/itinerary-pdf.ts`, seus testes e componentes consumidores.

- [ ] Propagar distância/tempo da rota escolhida aos custos e ao PDF.
- [ ] Incluir pedágios no total somente quando a rota for coberta pelos dados oficiais existentes; fora dela, mostrar desconhecido.
- [ ] Incluir rota, data/saída, janela diurna, duração prevista e destino no resumo e PDF.
- [ ] Testar que o fallback local é usado em desenvolvimento e ignorado em `NODE_ENV=production`; Groq continua primário em produção.
- [ ] Manter erros de IA acionáveis e dados do usuário; nunca expor segredos.

### 6. Tutorial Vercel e documentação

**Arquivo:** criar `docs/deploy-vercel.md`; atualizar a especificação aprovada para localização, rota variável, tarifa desconhecida fora da BR-040, fallback FreeLLM apenas local e valores das praças Via Cristais corrigidos.

- [ ] Documentar criação/importação do repositório, integração GitHub/Vercel, branch de produção, comandos atuais do repo, `GROQ_API_KEY`, redeploy após env, verificações, domínio, rollback e troubleshooting.
- [ ] Explicar que `LOCAL_LLM_API_KEY` e `localhost:3002` são somente para desenvolvimento local e não devem ser configurados como fallback na Vercel.
- [ ] Explicar as limitações/políticas dos serviços públicos de geocodificação e roteamento e como trocar o endpoint.

### 7. Verificação

- [ ] `npm run typecheck`
- [ ] testes focados e `npm test`; registrar claramente qualquer falha preexistente só após comparação com baseline.
- [ ] `npm run lint` nos arquivos alterados, `npm run build` e preview da saída de produção.
- [ ] QA real no navegador em desktop e mobile: wizard inicial, geolocalização permitida/negada, busca manual, troca de veículo, destino recomendado, horário diurno, duração estendida, custos, IA indisponível/fallback local de dev e download PDF.
- [ ] Após QA, parar somente os servidores iniciados para esta validação e confirmar as portas livres, conforme preferência prévia do usuário.
