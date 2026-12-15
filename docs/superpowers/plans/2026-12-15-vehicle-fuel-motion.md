# Entrega: pesquisa da viagem, Motion e branch prod

## Escopo e arquitetura

- Manter TanStack Start/React, Leaflet/OSRM, preferências locais e custos determinísticos; sem banco/login ou checkout novo.
- Reaproveitar o servidor Groq, mas separar `GROQ_RESEARCH_MODEL` do modelo do itinerário. Segredos nunca chegam ao bundle.
- `vehicle-fuel-ai.ts`: contratos compartilhados, validações e URLs externas.
- `vehicle-fuel-research.server.ts`: browser_search obrigatório, correspondência de veículo, filtro de postos por data/geometria, média em código.
- `vehicle-fuel-ai.server.ts` + `vehicle-fuel-lookup.ts`: fronteira servidor, cache limitado, deduplicação, mensagens seguras.
- `route-service*`: geocodificação reversa usando a mesma fila/cache do serviço de localidades.
- `trip-setup-dialog`, `trip-app` e componentes auxiliares: pesquisa parcial, localidade explícita, prevenção de respostas antigas, retry e edição manual preservada, menu de navegação e Motion acessível.

## Critérios de aceitação

1. Modelo/versão, ano e combustível são enviados juntos; dados sem fonte oficial reconhecida não substituem o perfil. Ausência de consumo oficial não inventa valor nem impede aproveitar tanque encontrado.
2. Combustível consulta a geometria escolhida automaticamente; preços de postos individuais têm fontes/datas/coordenadas, média determinística, descarte de antigos/futuros/fora do corredor. Falha mantém preço manual identificado.
3. Botão discreto no mapa abre menu operável por teclado com Google Maps/Waze e informa limites das paradas/recálculo externo.
4. Origem manual/GPS mostra localidade explicitamente; falha de geocodificação mostra coordenadas. GPS não é persistido nas preferências.
5. Motion anima feedback/modal/cards sem esconder SSR e respeita movimento reduzido.
6. Typecheck, lint, suíte automatizada, browser QA desktop/mobile e build SSR exercitados. Testes sintéticos não são evidência de pesquisa Groq real.
7. Commit no GitHub com main e prod sincronizadas e SHA remoto conferido; usuário configura a Vercel para rastrear prod.

## Validação

```bash
npm run typecheck
npm test
npm run lint
node --test src/components/trip-frontend.browser.test.mjs
npm run check:auth
npm run build
npm run preview:restart
```

Os testes herdados que inspecionam receitas opcionais do sandbox Grok são ignorados explicitamente quando essas receitas (não distribuídas pelo Git) estão ausentes; os testes funcionais dos scripts continuam executados. Auditar dependências existentes separadamente antes de uma exposição pública ampla.

Contribuições monetárias: apenas orientação sobre Pix direto foi solicitada durante esta entrega; não configurar pagamento ou publicar chave sem autorização/dados do favorecido.
