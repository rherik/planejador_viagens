# Rota Livre

Planejador pessoal de viagens rodoviárias para quem viaja de carro ou motocicleta. O Rota Livre ajuda a transformar origem, destino, veículo e ritmo de viagem em um roteiro editável com mapa, recomendações, horários e custos estimados — sem vender pacotes, passagens ou reservas.

## Configuração e publicação

- [Tutorial de variáveis de ambiente: Redis, IA, Google Places e Vercel](docs/ROTA_LIVRE_TUTORIAL_AMBIENTE.md).
- [Modelo de configuração sem credenciais](docs/etapa4.env.example).
- [Pesquisa de mercado e SEO](docs/ROTA_LIVRE_PESQUISA_MERCADO.md).
- [Notas técnicas da etapa 3](docs/ROTA_LIVRE_ETAPA3.md).

## O que a plataforma faz

- Solicita localização pelo navegador somente quando a pessoa escolhe essa opção; identifica a localidade do GPS e também aceita origem e destino pesquisados manualmente. Sem nome disponível, exibe as coordenadas.
- Atualiza a localização durante o uso quando a pessoa autorizou o acompanhamento. Coordenadas de GPS não são gravadas nas preferências persistidas.
- Recomenda destinos brasileiros a partir da origem disponível, considerando distância/tempo rodoviário estimados, veículo e preferência de viagem diurna. Após configurar a viagem, as recomendações ficam recolhidas no fim da página para priorizar as estatísticas da rota.
- Mostra previsão meteorológica horária na saída e em até cinco pontos do percurso, quando a data cabe na janela de 16 dias, com indicação de fonte e possibilidade de tentar novamente; não inventa previsão fora da janela.
- Oferece mapa em tela cheia com saída por Escape, controles de zoom e zoom pela roda do mouse. O título no cabeçalho leva à home.
- Calcula percurso e geometria de rota via OSRM; exibe distância, estimativa mínima de chegada, margem planejada, pausas e janela diurna aproximada (06h–18h).
- Ajusta classe (Moto/Carro), modelo/ano e parâmetros do veículo: combustível, consumo, capacidade total do tanque, volume utilizável antes da reserva e preço por litro. Pesquisa por IA na própria seção de personalização, com indicação das fontes propostas para conferência; dados sem fonte compatível continuam manuais.
- Separa consumo/custo total da viagem de litros mínimos a comprar na estrada. Calcula autonomia até a reserva e um limite de planejamento com margem editável (20% por padrão); não apresenta o limite como um posto verificado.
- Identifica possíveis praças federais próximas à rota com dados da ANTT e soma tarifas verificadas quando disponíveis. Não assume tarifa desconhecida como R$ 0.
- Usa IA Groq e Gemini no servidor, com Redis para limites e cache em produção, para buscar especificações veiculares e referências de preços de postos no corredor escolhido, além de organizar paradas e sugerir itens. Distâncias, custos e estimativas continuam calculados pelo aplicativo; os dados encontrados pela web são referências sujeitas a conferência.
- Permite criar e classificar paradas adicionais, marcar checklist, calcular o orçamento por categoria e baixar o roteiro com gráfico de despesas em PDF. As paradas escolhidas são guardadas localmente sem salvar coordenadas do GPS do dispositivo.
- Mantém o resumo “Um plano de estrada, não um pacote turístico” recolhido no fim da página após configurar a viagem.
- Permite fechar o assistente inicial sem preencher dados e explorar a plataforma antes de configurar uma viagem.

## Limites e transparência

- Este é um planejador, não um serviço de agência, reserva ou navegação curva a curva.
- O mapa oferece atalhos para abrir a rota no Google Maps ou no Waze. O Waze pode recalcular a partir da localização atual e não recebe as paradas intermediárias do planejador. A consulta opcional Google Places fica em `/consultar-locais`, sem mapa nem exportação, desabilitada por padrão. Preços, quando disponíveis, não são cotações em tempo real.
- A plataforma não fornece trânsito ao vivo, disponibilidade de hospedagem ou garantia de chegada.
- Rotas, tempos, consumo e custos são estimativas. O preço de combustível pode vir de pesquisa web com IA, mas não é cotação em tempo real e deve ser confirmado no posto; a estadia depende dos valores informados pelo usuário.
- A identificação de praças federais pela ANTT não garante cobrança ou cobertura nacional de tarifas. Tarifas desconhecidas não entram no subtotal conhecido. Valide sentidos, free flow, classe e vigência.
- O FreeLLM em `127.0.0.1:3002` é um fallback pessoal de desenvolvimento local. Uma aplicação publicada na Vercel não consegue acessar o computador do proprietário; o fallback local é desabilitado em produção.
- O projeto usa Nominatim/OpenStreetMap para busca de localidades e OSRM para rotas. Veja `docs/deploy-vercel.md` para as políticas e limitações dos serviços públicos, atribuição e opções de configuração.

## Stack

- React 19, TypeScript, TanStack Start/Router e Vite.
- Tailwind CSS v4, Radix UI, Leaflet e Motion (`motion/react`), respeitando movimento reduzido.
- Zod para validar dados de entrada e respostas da IA.
- Groq e Gemini server-side, Redis REST para cache e quotas em produção, com FreeLLM pessoal apenas no ambiente local de desenvolvimento.
- jsPDF para o resumo em PDF.
- Node.js test runner, TypeScript e ESLint.
- Nitro com preset Vercel para o build de produção.

## Requisitos

- Node.js 22.x.
- npm.
- Acesso à internet para geocodificação, rotas, recomendações e chamadas da IA.
- Chave Groq opcional para gerar sugestões com IA. A plataforma continua utilizável sem ela; nesse caso, os cálculos determinísticos continuam disponíveis e a interface informa que a IA não está configurada.

## Executar localmente

```bash
git clone https://github.com/rherik/planejador_viagens.git
cd planejador_viagens
npm install
npm run dev
```

Abra `http://localhost:8080`. O primeiro acesso apresenta o assistente de viagem; use o X para fechá-lo e conhecer a plataforma sem inserir dados. A aplicação salva as preferências de viagem no armazenamento local do navegador, mas não persiste coordenadas GPS.

### Variáveis locais opcionais

Crie ou preserve `.env.local` (ignorado pelo Git); use o [tutorial completo](docs/ROTA_LIVRE_TUTORIAL_AMBIENTE.md) e o [modelo de variáveis](docs/etapa4.env.example). O exemplo a seguir resume apenas o provedor e os endpoints antigos; em produção Redis e segredo HMAC também são necessários para pesquisa externa. Nunca inclua valores reais em commits, no cliente ou em variáveis com prefixo `VITE_`.

```dotenv
GROQ_API_KEY=<chave-da-sua-conta-groq>
GROQ_MODEL=openai/gpt-oss-20b
GROQ_RESEARCH_MODEL=openai/gpt-oss-20b

# Somente para o FreeLLM executado neste computador durante desenvolvimento:
LOCAL_LLM_API_KEY=<chave-local>
LOCAL_LLM_MODEL=auto

# Omitir estas duas variáveis mantém os endpoints públicos padrão:
# GEOCODER_BASE_URL=https://nominatim.openstreetmap.org
# ROUTING_API_BASE_URL=https://router.project-osrm.org
```

A chave Groq é lida somente no servidor. As variáveis `LOCAL_LLM_*` não habilitam um fallback remoto e não devem ser cadastradas na Vercel. `VITE_AUTH_ENABLED=false` está definido em `.grok/app-env.json` para este projeto sem login; mantenha esse valor também no ambiente Vercel.

## Comandos de desenvolvimento

```bash
npm run dev          # servidor local em http://localhost:8080
npm run typecheck    # verificação TypeScript
npm test             # testes de unidade e integração do projeto
npm run lint         # ESLint
npm run check:auth   # invariantes de configuração de autenticação
npm run build        # build SSR para Vercel e etapa de migração configurada
npm run preview      # testar o build localmente
```

A etapa de migração não exige banco de dados para o planejador atual: sem `DATABASE_URL`, ela é ignorada. Não habilite autenticação nem configure um banco de produção sem preparar o fluxo de banco e login correspondente.

## Como os custos são calculados

1. Combustível consumido na viagem: distância rodoviária ÷ consumo informado para o modelo/ano (km/L). Custo estimado: esse consumo × preço por litro. O preço pode vir da média de postos com preço publicado, data e fonte; se não houver resultado válido, mantém o valor manual ou a referência de simulação explicitamente indicada. Não é preço em tempo real.
2. Autonomia antes da reserva: volume utilizável informado ou encontrado para aquele modelo/ano × consumo. Reserva = tanque total − volume utilizável; não há reserva fixa por marca ou classe. Sem valor de reserva verificável, confirme o volume utilizável manualmente. Autonomia de planejamento: autonomia antes da reserva × (1 − margem de segurança/100); padrão 20%, ajustável entre 0% e 50%.
3. Paradas planejadas: com saída de tanque cheio e reabastecendo até encher antes de cada marco, o cálculo estima quantas paradas cabem na distância e na autonomia de planejamento. O marco é um limite de distância, NÃO a localização de um posto. Verifique previamente postos abertos e acessíveis no trajeto; não dependa da reserva.
4. Mínimo de litros a comprar no percurso para chegar ainda com a reserva: máximo entre zero e (consumo da viagem + reserva − tanque inicial cheio). A compra real varia com os volumes e locais abastecidos, e não representa o custo total do combustível consumido.
5. Pedágio: soma das praças cadastradas para a BR-040 Rio–Brasília e a classe de veículo; motocicletas são tratadas conforme a isenção cadastrada nas fontes.
6. Hospedagem: entra na soma somente quando o usuário informar um valor.
7. Total: soma os valores conhecidos. Tarifas fora da cobertura não são convertidas em zero nem incluídas como se fossem gratuitas.

O catálogo local de especificações oficiais começa vazio: apenas entradas com versão, ano, combustível e URL de origem específica por valor podem ser adicionadas. Os perfis iniciais são simulações editáveis, não fichas oficiais. A pesquisa por IA tenta obter valores atribuídos a fontes permitidas, mas uma URL plausível não prova o conteúdo: confira o manual e o consumo para a versão exata antes de viajar.

## IA e privacidade

- O navegador envia pedidos às funções de servidor; chaves de provedor não são incluídas no bundle público. As pesquisas enviam à Groq os dados do veículo e referências geográficas necessárias. A geocodificação reversa envia coordenadas ao serviço de localidades configurado.
- A resposta é validada por schema e limitada às paradas fornecidas. Custos, distância e estimativas são calculados pelo aplicativo.
- O FreeLLM local é considerado apenas em desenvolvimento e somente se responder em `127.0.0.1:3002`; produção usa Groq e mantém o itinerário atual se a IA falhar.
- A localização do navegador exige permissão explícita e pode ser negada. A origem manual permanece disponível.
- O projeto não grava histórico de coordenadas GPS; preferências de rota e veículo são locais ao navegador.

Detalhes de pesquisa, fontes, limites, navegação externa e testes: [`docs/vehicle-fuel-ai.md`](docs/vehicle-fuel-ai.md).

## Publicação

Use o tutorial detalhado em [`docs/deploy-vercel.md`](docs/deploy-vercel.md). Ele cobre importação do repositório privado, branches de Preview/Production, build, variáveis seguras, verificações, domínio, rollback e solução de problemas. O repositório não contém um fluxo de CI/CD próprio; conecte-o à Vercel conforme o guia.
