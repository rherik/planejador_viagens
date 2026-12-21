# Rota Livre — etapa 3: pedágios, IA e orçamento

## Aplicação

Use o pacote etapa 3 sobre a etapa 2, ou o cumulativo sobre o ZIP original. Confira git status/diff antes de substituir; preserve modificações locais. Node 22, npm ci, npm run typecheck, npm test, npm run lint, npm run build. Sem novas dependências. Acrescente as variáveis de docs/etapa3.env.example ao ambiente de servidor; não sobrescreva seu arquivo existente. Configure Redis, segredo HMAC e proxy confiável antes de produção. Para Vercel é usado o cabeçalho x-forwarded-for da plataforma. Fora dela configure TRUSTED_CLIENT_IP_HEADER apenas se seu proxy sobrescrever o cabeçalho, bloquear acesso direto e impedir spoofing; não confie em cabeçalhos arbitrários. IPs de NAT compartilhado compartilham quota; VPN/IP rotativo pode contorná-la. Autenticação/ID estável, WAF e limites por conta são próximos passos.

## Pedágios

Fonte: https://dados.antt.gov.br/pt_BR/dataset/praca-de-pedagio . Consulta server-side do CSV público; parser de coordenadas e registros ativos, cache de 24h por instância, stale até 7 dias em falha e cooldown de 5 minutos. Se indisponível, snapshot local restrito às 7 praças Via Cristais, explicitamente indicado. Cruzamento com segmentos da geometria, tolerância de 150m, ordenação por km, repetição de passagens e tratamento conservador de registros próximos/ambíguos. Proximidade não prova passagem em pista correta. Tarifa automática somente se correspondência de identidade/coordenadas, classe e ambos os sentidos foram confirmados. Dados faltantes ficam desconhecidos, não gratuitos. Subtotal conhecido entra no orçamento; usuário pode substituir manualmente pelo total conferido. PDF identifica estimativa parcial. Não há cobertura integral das concessões estaduais, free flow ou descontos de tags. O trecho antigo BR040 permanece apenas para sugestões legadas de paradas, não para total tarifário.

Referências oficiais para os sete preços iniciais: https://www.gov.br/antt/pt-br/assuntos/rodovias/concessionarias/lista-de-concessoes/via-cristais/revisoes-e-reajustes/localizacao-das-pracas-de-pedagio e https://www.gov.br/antt/pt-br/assuntos/rodovias/concessionarias/lista-de-concessoes/via-cristais/revisoes-e-reajustes/tarifas-de-pedagio . Revisados em 17/12/2026; tarifa base publicada em setembro/2026, automóveis P1-P7: R$ 12,10; 12,20; 12,40; 12,20; 12,30; 12,50; 16,60. Motocicletas isentas nesse trecho, não em todo o Brasil. Revisão interna requerida até 17/01/2027 (não é vencimento oficial). Atualize src/data/antt-tariffs.ts após conferência oficial. A integração nacional não foi exercitada com CSV real devido a DNS/rede indisponível; testes usaram fixtures. É necessário testar com a fonte real antes de produção. As tarifas referem-se à data de consulta, não são garantidas para uma viagem futura.

## Google Places e ANP

Rota independente /consultar-locais, sem mapa; busca textual, até cinco estabelecimentos, média e quantidade de avaliações, link para avaliações completas e preços de combustível quando disponíveis. Não extrai dados da interface do Google Maps; usa Places API (New), com chave exclusivamente no servidor. Não persiste resultados, não os sobrepõe ao Leaflet e não os exporta. Ativação opcional, desabilitada por padrão. Consultas de Places têm limite separado de 2/h, 5/24h por IP e teto global padrão de 20/dia. Google requer faturamento, campos rating e fuelOptions podem disparar SKUs mais caros; confirme cotas, atribuição, termos e privacidade antes de habilitar. Configurar restrição de API e orçamento/cotas no console Google Cloud. Documentação: https://developers.google.com/maps/documentation/places/web-service/text-search ; https://developers.google.com/maps/documentation/places/web-service/policies ; https://developers.google.com/maps/billing-and-pricing/pricing . ANP: https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas . A tela aponta para a ANP, mas ETL automático de preços por posto ainda não implementado. A pesquisa de preços via IA preexistente passa a exigir ação explícita, com fontes e ressalvas.

## IA e controle de custos

Confirmar veículo e preencher dados: selecionar nome, versão, ano e combustível, confirmar, consultar catálogo local e só depois pesquisa externa. Campos de consumo, tanque e reserva são preenchidos se retornarem dados válidos e compatíveis, sem sobrescrever edição manual posterior. Se desconhecidos, manter entrada manual. Fontes e compatibilidade de identidade são checadas pelo fluxo existente; pesquisa por IA não é garantia de exatidão técnica. Consulte manual do fabricante antes de viajar.

Redis REST compartilhado, rate limiting Lua atômico em janelas móveis de 2/h e 5/24h por IP pseudonimizado, compartilhado por pesquisa veicular, preços via IA e itinerário. Acertos de catálogo/cache não consomem a quota externa. Deduplicação por chave com lock de 60s; resultados veiculares 24h, combustível 30min. Circuit breaker compartilhado (60s; 120s em 429), tentativas Groq/Gemini contabilizadas individualmente, inclusive fallback. Limite global padrão 100/dia e por provedor 50/dia configuráveis. Ajustar aos limites e custos reais de cada conta, pois quantidade de chamadas não equivale a tokens/custo. Falha de Redis/configuração em produção bloqueia chamadas pagas, preservando cálculos manuais. Memória somente no desenvolvimento sem Redis. Não implementa terceiro provedor OpenAI nem banco persistente curado, HA do próprio Redis, proteção DDoS ou SLA garantido. Utilizar Redis gerenciado com monitoramento e disponibilidade contratada. Referência: https://upstash.com/docs/redis/features/restapi .

## Orçamento e PDF

Barra anterior substituída por gráfico de rosca SVG com cores das categorias, valores, percentual e total conhecido ao centro. PDF usa mesmas frações/cores e desenho vetorial jsPDF, com legenda e paginação; sem nova biblioteca. Valores vazios não são zero, não entram na distribuição e permanecem indicados como não informados. Pedágios parciais explicitados. PDF real ainda não homologado.

## Homologação antes de publicar

- npm ci, npm run typecheck, npm test, npm run lint, npm run build.
- Executar aplicação e testes Playwright; gerar PDF com 0, 1 e 7 despesas, validar gráfico/legenda, paginação, totais e links.
- Rota por Via Cristais, sem praças, com via paralela, ida/volta e moto; verificar contra dados oficiais e manualmente validar sentidos, free flow e tarifas estaduais.
- Com Redis de teste, realizar chamadas concorrentes por mesmo IP em duas instâncias; verificar terceira em uma hora e sexta em 24h bloqueadas; confirmar hits sem cobrança; simular 429, falha do Redis e tentativa de adulterar IP.
- Validar pesquisa de veículo por versão/ano/combustível, fontes do fabricante, campos editados e ausência de especificações.
- Google Places: revisar políticas de atribuição e licenciamento, habilitar em ambiente de homologação, verificar preço e data com um posto real, controlar gasto e testar ausência de preço/avaliação; confirmar que dados não chegam ao Leaflet/PDF.

## Pendências

ETL nacional de tarifas federais e estaduais, free flow/sentido e classe, importador ANP com identificação de postos, catálogo persistente versionado com fontes do fabricante, autenticação/limite por conta, alertas de tokens/custos, testes E2E e políticas de privacidade/atribuição, infraestrutura Redis monitorada, limite de tamanho de requisições/WAF, demais itens de docs/ROTA_LIVRE_RECOMENDACOES_PENDENTES.md.
