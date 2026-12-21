# Rota Livre — configuração de ambiente, do zero à produção

**Versão:** etapa 4, 17/12/2026 | **Ambiente:** Node 22, WSL/Linux e Vercel.  
O tutorial corresponde aos arquivos cumulativos da etapa 3 e ao pacote de SEO da etapa 4. Não precisa contratar Redis, Places ou novos provedores para testar os cálculos básicos. A pesquisa externa em produção requer Redis e pelo menos um provedor de IA configurado. Não publique chaves em commits, prints, chats ou logs.

## 1. Crie o Redis no Upstash

1. Acesse <https://console.upstash.com/redis> e selecione Redis → Create Database.
2. Na tela de criação, preencha:

| Campo | Valor recomendado | Motivo |
|---|---|---|
| Name | `rota-livre` (ou `rota-livre-dev` para teste separado) | Identificação do banco. Não é uma variável de ambiente. |
| Primary Region | São Paulo, Brazil (sa-east-1), se o backend também executar no Brasil | Menor latência entre backend e Redis. Se a função executar em outra região, considere aproximar os dois. |
| Read Regions | Vazio | Réplicas de leitura são opcionais e pagas; o controle de quota precisa de escrita consistente. |
| Eviction | OFF | Evita expulsar contadores de quota quando o limite de armazenamento for atingido. |
| Plano | Free | Inicialmente, sem cadastrar cartão. Se a conta não oferecer Free, não confirme um plano pago sem avaliar custos. |

3. Clique Next, escolha Free e confirme a criação. Na documentação consultada, o Free tem 256 MB e 500 mil comandos/mês. Não são 500 mil pesquisas de IA: uma pesquisa faz vários comandos Redis. Confira a disponibilidade e os limites exibidos na sua conta. Adicionar cartão pode migrar recursos gratuitos para Pay-as-you-go; não adicione apenas para remover o aviso amarelo.
4. Abra o banco → Details → REST API. Copie a URL `https://...upstash.io` e o **Token padrão com escrita**. Não use Read Only Token, endpoint TCP, senha de outra conta, Management API Key ou `redis://...`.
5. Não é necessário criar tabelas, inserir registros, executar migrations Redis ou instalar Redis no WSL. O código cria chaves com prefixo `rota-livre:v3:` e TTL automaticamente.

Documentação: <https://upstash.com/docs/redis/overall/getstarted>, <https://upstash.com/docs/redis/features/restapi>, <https://upstash.com/pricing/redis>, <https://upstash.com/docs/redis/help/faq>.

## 2. Crie o arquivo no WSL

No terminal, estando na raiz do projeto:

```bash
cd ~/codigos/planejador_viagens
node -v
# Preserve os valores existentes; crie somente se não existir.
touch .env.local
chmod 600 .env.local
nano .env.local
```

Se preferir VS Code, `code .env.local`. Consulte `docs/etapa4.env.example` (após aplicar o ZIP desta etapa) e acrescente os campos necessários sem duplicar chaves. `.env.local` já é ignorado pelo Git. Valores em maiúsculas à esquerda são os nomes exatos; à direita, use os dados reais do console, não os exemplos.

### Configuração mínima para Redis e Groq

```dotenv
VITE_AUTH_ENABLED=false
UPSTASH_REDIS_REST_URL=https://SEU-ENDPOINT.upstash.io
UPSTASH_REDIS_REST_TOKEN=COLE_O_TOKEN_DE_ESCRITA
AI_IP_HASH_SECRET=COLE_O_SEGREDO_GERADO
GROQ_API_KEY=COLE_SUA_CHAVE_GROQ
GROQ_MODEL=openai/gpt-oss-20b
GROQ_RESEARCH_MODEL=openai/gpt-oss-20b
AI_GLOBAL_DAILY_ATTEMPTS=100
AI_GROQ_DAILY_ATTEMPTS=50
AI_GEMINI_DAILY_ATTEMPTS=50
AI_LOCAL_DAILY_ATTEMPTS=50
GOOGLE_PLACES_ENABLED=false
GOOGLE_PLACES_DAILY_ATTEMPTS=20
VITE_SEO_INDEXABLE=false
```

### O segredo AI_IP_HASH_SECRET

Não é uma credencial do Upstash nem da Groq. Gere um valor aleatório localmente:

```bash
openssl rand -hex 32
```

Copie os 64 caracteres que aparecerem para `AI_IP_HASH_SECRET`. Alternativa Node:

```bash
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

O segredo transforma IPs em identificadores HMAC para o rate limiting. Mantenha o mesmo segredo entre instâncias da mesma produção; use outro no teste. Rotacionar o segredo muda as identidades e pode reiniciar a quota de IP vigente. Não é anonimização absoluta; trate como dado pseudonimizado.

## 3. Valide o Redis antes de usar a IA

Após aplicar o pacote da etapa 4:

```bash
node --env-file=.env.local --experimental-strip-types scripts/check-redis.mjs
```

Saída esperada (não é resultado obtido com sua conta):

```text
Configuração REST: presente.
PING: OK
Escrita e leitura: OK
Lua e rate limiting: OK (1,1,0)
Redis pronto para homologação da aplicação. Nenhuma chamada de IA foi feita.
```

O script testa PING, SET/GET e o mesmo Lua de quota em uma chave aleatória de diagnóstico, com expiração e remoção. Não usa nem reseta contadores de usuários. Não exibe tokens. Consome poucos comandos Redis, mas não chama provedores de IA. Se houver falha, veja o passo 10.

Para confirmar que o arquivo não será enviado ao Git:

```bash
git check-ignore .env.local
git status --short
```

## 4. Groq — principal

1. Entre em <https://console.groq.com/keys> e crie uma chave dedicada ao projeto.
2. Copie para `GROQ_API_KEY`, nunca para `VITE_GROQ_API_KEY`.
3. `GROQ_MODEL=openai/gpt-oss-20b` é o modelo inicial para organização do itinerário. `GROQ_RESEARCH_MODEL=openai/gpt-oss-20b` é a pesquisa com browser_search; o código admite apenas GPT-OSS 20B e 120B nesse fluxo e tenta o outro se necessário.
4. Confira o catálogo, permissões da ferramenta e limites reais: <https://console.groq.com/docs/models>, <https://console.groq.com/docs/rate-limits>, <https://console.groq.com/docs/tool-use/built-in-tools/browser-search>. Limites mudam por plano/modelo. A API de pesquisa pode ter cobrança própria; não assuma gratuidade.
5. Comece com o teto diário de 50 tentativas, ou menor de acordo com a conta. O código aceita inteiros positivos; zero não desativa um provedor, volta ao valor padrão. Para desativar, remova sua chave. Se quiser controlar gasto, ajuste também as cotas no painel do provedor.

## 5. Gemini — fallback opcional

1. Acesse <https://aistudio.google.com/apikey> e selecione/crie um projeto.
2. Gere uma API key e coloque em `GEMINI_API_KEY` no servidor.
3. O código atual usa `gemini-3-flash-preview` como padrão histórico. Não dependa desse ID sem confirmar sua disponibilidade. Confira <https://ai.google.dev/gemini-api/docs/models>, <https://ai.google.dev/gemini-api/docs/pricing>, <https://ai.google.dev/gemini-api/docs/google-search> e escolha um ID `gemini-...` habilitado para generateContent e, para pesquisa, Google Search grounding.
4. Defina `GEMINI_MODEL=ID_REAL_DISPONIVEL` substituindo o exemplo. Se o modelo estiver indisponível ou grounding não estiver incluído na sua conta, mantenha Gemini desabilitado (sem chave). Não habilite faturamento apenas para testar sem antes avaliar a cobrança.
5. A pesquisa veicular tenta Groq e, se necessário, Gemini. Preencher manualmente continua disponível mesmo sem chaves.

## 6. Limites: o que preencher e o que é fixo

| Variável | Valor inicial | Significado |
|---|---:|---|
| AI_GLOBAL_DAILY_ATTEMPTS | 100 | Tentativas externas somadas em 24h, incluindo fallbacks. |
| AI_GROQ_DAILY_ATTEMPTS | 50 | Tentativas Groq em 24h. |
| AI_GEMINI_DAILY_ATTEMPTS | 50 | Tentativas Gemini em 24h. |
| AI_LOCAL_DAILY_ATTEMPTS | 50 | Tentativas da contingência local em desenvolvimento. |
| GOOGLE_PLACES_DAILY_ATTEMPTS | 20 | Teto separado de Places, somente se habilitado. |

As regras de **2 pesquisas externas por hora e 5 por 24h por IP** são fixas no código, compartilhadas entre IA veicular, combustível e itinerário. Acertos de catálogo/cache não consomem essa quota. Uma pesquisa pode consumir mais de uma tentativa por causa do fallback. O limite global protege volume, não valor monetário, tokens, ferramenta de busca ou garantia de gratuidade. Erros também podem consumir tentativas. O código bloqueia novas chamadas de IA/Places em produção quando Redis ou identificação confiável falhar. Em dev sem Redis utiliza memória; sem proxy todos os acessos locais compartilham a identidade local. Não habilite Eviction nem apague chaves de quota para contornar limites: **mantenha Eviction OFF**.

## 7. Google Places e ANTT

Google Places não é obrigatório. Mantenha `GOOGLE_PLACES_ENABLED=false` até decidir usar a API paga/faturável.

Para habilitar:

1. Em <https://console.cloud.google.com/>, crie um projeto dedicado.
2. APIs & Services → Library → ative **Places API (New)**.
3. Configure faturamento somente se aceitar os termos e custos. Em Billing, crie alertas e configure as cotas no painel da API. Alertas de orçamento não bloqueiam gastos automaticamente.
4. Credentials → Create credentials → API key. Em API restrictions, escolha Restrict key → Places API (New). Use restrição de IP de servidor se tiver saída fixa; Vercel serverless nem sempre tem IP fixo. Não use restrição de referrer para uma chave que só opera no backend. Restrinja a API mesmo se não houver IP fixo.
5. Configure `GOOGLE_PLACES_API_KEY`, `GOOGLE_PLACES_ENABLED=true` e `GOOGLE_PLACES_DAILY_ATTEMPTS=20` (ou menor). Reinicie. Visite `/consultar-locais`. Teste uma pesquisa sem preços primeiro. `fuelOptions` pode implicar SKU mais caro; avaliações e preços podem estar ausentes.

Docs: <https://developers.google.com/maps/documentation/places/web-service/get-api-key>, <https://developers.google.com/maps/documentation/places/web-service/usage-and-billing>, <https://developers.google.com/maps/documentation/places/web-service/policies>.

ANTT: **nenhuma chave nem variável nova**. O código consulta CSV público e tem cache/fallback restrito; tarifas ainda são parciais. Confirme contra concessionárias. ANP: a integração automática de preços ainda não foi implementada. A página fornece o link público de consulta.

## 8. Variáveis opcionais e SEO

| Variável | Preencher? | Finalidade |
|---|---|---|
| VITE_AUTH_ENABLED | false | Projeto sem autenticação; flag pública. |
| TRUSTED_CLIENT_IP_HEADER | Não na Vercel | Fora da Vercel, só quando proxy confiável remove cabeçalhos do cliente e injeta o IP real; bloqueie acesso direto ao backend. Ex. `X-Real-IP`. |
| GEOCODER_BASE_URL | Não, inicialmente | Geocodificador; padrão Nominatim. URL-base sem `/search`. |
| ROUTING_API_BASE_URL | Não, inicialmente | OSRM; URL-base sem `/route/v1`. |
| LOCAL_LLM_API_KEY / LOCAL_LLM_MODEL | Não em produção | Fallback FreeLLM já existente para itinerário em dev; não configura uma URL arbitrária nem conecta Ollama automaticamente. |
| VITE_PUBLIC_SITE_URL | Só com domínio real | `https://SEU-DOMINIO-PUBLICO` sem caminho, query ou fragmento. |
| VITE_SEO_INDEXABLE | false local/preview; true produção homologada | Habilita indexação, canonical e sitemap na compilação de produção. |
| VITE_PUBLIC_HOSTNAME | Opcional | Host público sem protocolo para metadados de compartilhamento existentes. |

Não coloque chaves em nenhuma variável com prefixo VITE_. O nome da região Redis não é variável. Os serviços públicos de rota e geocodificação possuem políticas/limites e não oferecem garantia de escalabilidade; valide antes de lançamento.

## 9. Configure na Vercel

1. Abra o projeto → Settings → Environment Variables. Cadastre os nomes e valores um por um. O valor não inclui o nome da variável, aspas ou `=`. Marque Sensitive para segredos quando disponível.
2. Selecione **Production** para credenciais reais. Configure Preview apenas com credenciais/banco próprios de teste ou deixe sem IA. Se usar o mesmo Redis, as quotas são compartilhadas; não recomendo. No Free, confirme se há disponibilidade de outro banco; caso contrário, teste sem Redis localmente ou use uma conta/ambiente devidamente separado.
3. Configure `VITE_PUBLIC_SITE_URL` com o domínio oficial em HTTPS (não um URL temporário) e `VITE_SEO_INDEXABLE=true` somente em Production após homologação. Preview deve permanecer falso. A implementação também verifica VERCEL_ENV; mantenha System Environment Variables habilitadas.
4. Na Vercel não defina TRUSTED_CLIENT_IP_HEADER; o código usa x-forwarded-for quando VERCEL está presente. Em outro host, configure um proxy confiável. Evite NAT compartilhado como mecanismo de identificação de usuários únicos.
5. Faça Redeploy para carregar as variáveis e recompilar o SEO. Não basta salvar no painel. Consulte <https://vercel.com/docs/environment-variables/managing-environment-variables>.
6. Em local, salve .env.local, encerre o servidor e reinicie:

```bash
npm ci
npm run typecheck
npm test
npm run lint
npm run build
npm run dev
```

Abra <http://localhost:8080/>. Faça uma pesquisa de veículo confirmado e confira tanque/consumo/reserva, fontes, campos editados e comportamento com dados faltantes. Um cache hit pode não chamar provedor. Teste a terceira consulta distinta dentro de uma hora no ambiente de teste, não no banco de produção.

## 10. Diagnóstico rápido

| Sintoma | O que verificar |
|---|---|
| Next cinza na tela Redis | Preencha Name. Mantenha Read Regions vazio e Eviction OFF. |
| Redis 401/403 | Token incorreto, revogado ou sem permissão de escrita; confira o banco. |
| Redis 429 / erro de cota | Painel Usage; limite mensal de comandos/throughput; não contrate automaticamente. |
| PING funciona, SET/EVAL falha | Token somente leitura, permissões de ACL ou erro de cota. |
| Pesquisa indisponível em produção | URL/token Redis, segredo HMAC, IP confiável e chaves dos provedores. |
| Groq 401 / Gemini 403 | Chave inválida, projeto incorreto, permissões. |
| Groq/Gemini 429 | Cota de modelo, tokens, grounding ou orçamento. Aguarde janela do provedor e confira o painel. |
| Gemini 404 | Modelo antigo/indisponível para generateContent; escolha ID confirmado. |
| Places indisponível | Flag false, chave, faturamento, API New, restrição ou quota Redis. |
| Pedágio desconhecido | Cobertura parcial ou tarifa/sentido não confirmado; não é gratuito. |
| Site não aparece no Google | Produção com noindex, domínio errado, sitemap não publicado, proteção de deploy, ou indexação ainda não processada. |

Nunca use `FLUSHALL` / `FLUSHDB`, nem publique `.env.local` para pedir suporte. Se um segredo vazar, revogue e gere outro. No painel Upstash, monitore comandos, capacidade e atividade; a documentação prevê remoção de bancos gratuitos inativos. O teste Redis isolado não garante SLA, integração real dos provedores ou sucesso em produção.
