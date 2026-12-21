# Pesquisa de veículo, combustível e navegação

## Uso

- Em “Prepare sua viagem”, informe classe (carro/moto), modelo/versão, ano e combustível. “Buscar dados oficiais com IA” tenta localizar tanque e consumo declarado para essa combinação.
- O tanque e o consumo têm fontes independentes. Sem consumo oficialmente publicado (comum em modelos não cobertos por tabelas oficiais), só o tanque é preenchido; o consumo manual permanece e a interface informa a lacuna. Nenhum relato de usuário deve ser apresentado como declaração oficial.
- Depois do cálculo de uma rota, a busca de preços é automática. Enquanto uma consulta estiver em andamento, a tela de processamento impede edição; ao concluir ou falhar, o preço volta a ser editável e é possível tentar novamente sem perder uma edição posterior.
- “Abrir rota”, no mapa, permite escolher Google Maps ou Waze. Google recebe origem, destino e até três paradas em ordem para compatibilidade com navegadores móveis. O menu avisa quando outras paradas foram omitidas. Waze recebe o destino e usa a posição atual; nenhum dos aplicativos é obrigado a reproduzir a geometria do OSRM.
- A origem exibe a localidade pesquisada ou identificada por geocodificação reversa do GPS. Se o nome não estiver disponível, mostra coordenadas em vez de inventar cidade. A posição GPS não é gravada nas preferências do navegador.

## Pesquisa e validação

O navegador chama funções TanStack Start; somente o servidor conhece a chave. A Groq executa `browser_search` com `tool_choice: required`, sem `response_format` (não compatível com essa ferramenta). O JSON retornado é validado com Zod.

Especificações precisam corresponder ao nome/ano/combustível consultados, ter ao menos um valor encontrado e URL própria para cada valor. URLs de especificação são restritas a uma lista explícita de domínios de fabricantes/órgãos oficiais em `src/lib/vehicle-fuel-ai.ts`. Modelos/marcas sem fonte reconhecida continuam editáveis manualmente; adicione novos domínios somente após conferir o fabricante.

Para combustível:

1. A busca recebe localidades, combustível e até 16 pontos de referência da geometria calculada, não só origem/destino.
2. Cada posto deve trazer nome, localidade, coordenadas, preço por litro, fonte HTTPS e data da coleta/publicação do preço.
3. O servidor elimina dados inválidos, datas futuras ou com mais de 14 dias e postos a mais de 3 km da polilinha recebida (máximo 2.000 vértices amostrados no cliente). Para não dar peso extra a aliases do mesmo posto, observações a até 25 m são agrupadas conservadoramente, preservando a coleta mais recente; esse agrupamento pode excluir estabelecimentos distintos muito próximos.
4. A média aritmética dos postos aceitos é calculada no código, nunca pelo modelo. A data-resumo é a mais antiga da amostra, e cada posto mantém sua data.
5. Sem postos válidos, o preço manual/de referência permanece identificado como tal. A ausência de resultado não significa combustível gratuito.

Esses filtros não certificam semanticamente cada informação: um domínio oficial não comprova sozinho que a página confirma o ano/versão; coordenadas e datas extraídas pela IA também podem estar erradas. As fontes ficam disponíveis para conferência humana. O corredor geométrico não garante acesso ao posto pelo mesmo sentido da rodovia. A amostra não cobre todos os postos e não é cotação em tempo real. Confira veículo e preço antes da viagem.

## Configuração e limites

No ambiente do servidor:

```dotenv
GROQ_API_KEY=<segredo>
# Opcional; independente do modelo utilizado para organizar o itinerário:
GROQ_RESEARCH_MODEL=openai/gpt-oss-20b
```

Modelos de pesquisa aceitos: `openai/gpt-oss-20b`, `openai/gpt-oss-120b`, `openai/gpt-oss-safeguard-20b`. Configuração incompatível cai no primeiro. Sem chave, não existe pesquisa automática funcional; os campos manuais e o restante do planejador permanecem disponíveis. O FreeLLM local não é usado para inventar uma pesquisa web em produção.

Cada consulta tem timeout de 40 segundos e uma tentativa. Há cache limitado de resultados bem-sucedidos (veículo: 6h; combustível: 30min), deduplicação em andamento e limite de 8 consultas/minuto por instância aquecida. Em serverless esses controles são locais e reiniciáveis: configure orçamento no provedor e rate limiting/WAF na Vercel antes de expor uso amplo. A consulta automática após o usuário configurar a viagem pode consumir cota.

As localidades e referências geográficas necessárias são enviadas à Groq para pesquisar; a geocodificação envia coordenadas ao serviço configurado (Nominatim por padrão). Consultas reversas idênticas compartilham a requisição em andamento e cache de 5 minutos; nomes não são reutilizados entre coordenadas distintas. A fila do geocoder é limitada a 8 requisições por instância e rejeita consultas que esperaram mais de 15 segundos antes de iniciar. Não há histórico de GPS em banco nem persistência de coordenadas de dispositivo no localStorage; caches temporários em memória e logs operacionais dos provedores são distintos dessa persistência.

## UI e verificação

Motion (`motion/react`, projeto `motiondivision/motion`) fornece transições do modal, feedback assíncrono, cards e microinterações. A preferência `prefers-reduced-motion` é respeitada, sem esconder conteúdo inicial no SSR nem animar a geometria do Leaflet.

```bash
npm run typecheck
npm test
npm run lint
npm run build
# Com o servidor de desenvolvimento ativo:
node --test src/components/trip-frontend.browser.test.mjs
# Após build e npm run preview:restart; faz chamadas reais de geocodificação/rota:
QA_BASE_URL=http://127.0.0.1:8081 node scripts/trip-runtime-smoke.mjs
```

Testes unitários e fixtures de navegador são sintéticos e não comprovam uma resposta real da Groq. Validação ao vivo exige uma chave configurada; não confundir fluxo de erro testado com pesquisa real bem-sucedida.

## Referências técnicas

- Groq: https://console.groq.com/docs/tool-use/built-in-tools/browser-search
- Motion: https://github.com/motiondivision/motion e https://motion.dev/docs/react-accessibility
- Maps URLs: https://developers.google.com/maps/documentation/urls/get-started
- Waze: https://developers.google.com/waze/deeplinks
- Nominatim reverse: https://nominatim.org/release-docs/latest/api/Reverse/
