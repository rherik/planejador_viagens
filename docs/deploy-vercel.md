# Publicar o Rota Livre na Vercel

Guia do projeto atualizado em 14 de dezembro de 2026. O projeto já usa TanStack Start com Nitro para o destino Vercel e tem `vercel.json` com o comando de instalação de produção. Não use GitHub Pages para este projeto: a aplicação precisa de funções no servidor para Groq, geocodificação e cálculo de rotas. A integração TanStack Start + Nitro é o caminho documentado pela Vercel.[1]

## 1. O que será publicado

- Repositório privado: `rherik/planejador_viagens`.
- Branch de produção escolhida: `prod`.
- Branch de desenvolvimento: `main`.
- Pushes em branches diferentes da branch de produção geram Preview Deployments; pushes/merges na branch de produção geram Production Deployments.[2]
- O servidor pessoal FreeLLM em `127.0.0.1:3002` é somente um fallback de desenvolvimento. A Vercel não consegue acessar o computador do proprietário; não configure `LOCAL_LLM_API_KEY` nem `LOCAL_LLM_MODEL` no projeto Vercel.

Configure a branch rastreada no Dashboard da Vercel como `prod`. Criar essa branch no GitHub não altera automaticamente as configurações da Vercel. Nesta entrega `main` e `prod` devem apontar para o mesmo commit validado; mudanças futuras em `main` só chegam à produção após atualização deliberada de `prod`.

## 2. Importar o repositório privado

1. Entre na Vercel com a conta que usará o projeto.
2. No Dashboard, escolha **Add New → Project**.
3. Conecte o GitHub, se ainda não estiver conectado.
4. Se `rherik/planejador_viagens` não aparecer, abra as permissões da GitHub App da Vercel e conceda acesso a esse repositório privado; volte à tela de importação e atualize a lista.
5. Selecione `rherik/planejador_viagens` e clique em **Import**.
6. Defina um nome de projeto, por exemplo `rota-livre`.

## 3. Conferir as configurações de build

Na tela de configuração inicial ou depois em **Project → Settings → Build and Deployment**, confira:

- **Framework Preset:** `TanStack Start` (deixe a detecção automática se a Vercel já o identificou).
- **Root Directory:** raiz do repositório; não escolha uma subpasta.
- **Install Command:** o valor de `vercel.json` deve ser usado:

```bash
npm install --omit=dev --no-audit --no-fund
```

- **Build Command:**

```bash
npm run build
```

- **Output Directory:** deixe a detecção automática; o preset Nitro/Vercel define a saída do servidor. Não force `dist` como saída estática.
- **Node.js Version:** selecione `22.x` para corresponder ao ambiente local de referência do projeto.

O build chama Vite e depois `scripts/migrate.mjs`. Para o planejador sem autenticação/banco, não configure `DATABASE_URL`: o script pula a migração quando essa variável não existe. Se no futuro habilitar login ou banco, configure e valide o banco e o plano de migração separadamente antes do deploy.

## 4. Configurar variáveis de ambiente

Abra **Project → Settings → Environment Variables**. As variáveis adicionadas ou alteradas só entram em novos deployments; depois de salvar, faça um novo deployment ou use **Redeploy**.[3]

| Nome | Valor | Onde aplicar | Observação |
|---|---|---|---|
| `VITE_AUTH_ENABLED` | `false` | Production e Preview | O projeto não oferece login. É uma flag pública de build, não é segredo. |
| `GROQ_API_KEY` | A chave obtida na sua conta Groq | Production; Preview somente se quiser testar IA também nele | Cadastre como Secret/Sensitive quando a interface oferecer essa opção. Nunca use prefixo `VITE_`. |
| `GROQ_MODEL` | `openai/gpt-oss-20b` ou outro ID de produção que você escolha | Mesmos ambientes de `GROQ_API_KEY` | Opcional: o código usa `openai/gpt-oss-20b` como padrão. O catálogo oficial lista esse ID entre os modelos de produção na data deste guia; confira o catálogo antes de trocar ou fixar outro modelo.[4] |
| `GROQ_RESEARCH_MODEL` | `openai/gpt-oss-20b` | Mesmos ambientes de `GROQ_API_KEY` | Opcional e independente de `GROQ_MODEL`; a pesquisa exige um modelo compatível com `browser_search`. Veja `docs/vehicle-fuel-ai.md`. |
| `GEOCODER_BASE_URL` | Deixe ausente para usar `https://nominatim.openstreetmap.org` | Production/Preview, se for substituir o serviço padrão | Configure somente a URL-base, sem `/search`. |
| `ROUTING_API_BASE_URL` | Deixe ausente para usar `https://router.project-osrm.org` | Production/Preview, se for substituir o serviço padrão | Configure somente a URL-base, sem `/route/v1/...` ou `/table/v1/...`. |

### Variáveis que não devem ir para a Vercel

- Não configure `LOCAL_LLM_API_KEY` ou `LOCAL_LLM_MODEL`: são para o servidor FreeLLM do computador pessoal, disponível apenas no ambiente local.
- Não crie `VITE_GROQ_API_KEY`, `VITE_LOCAL_LLM_API_KEY` ou qualquer variável de chave com prefixo `VITE_`. Valores `VITE_` são incorporados ao cliente; a chave Groq precisa continuar somente no servidor.
- Não cadastre `DATABASE_URL` no escopo atual sem decidir habilitar e configurar banco de dados/autenticação.

Se quiser IA em Preview Deployments, selecione também o ambiente **Preview** para `GROQ_API_KEY` e `GROQ_MODEL`. Restrinja quem pode acessar os previews e considere que chamadas podem consumir a cota/uso da sua conta. Não assuma uso gratuito ou ilimitado; confira as condições exibidas na sua conta Groq.

## 5. Criar o primeiro Preview Deployment

1. Importe o repositório e use a branch `main` para conferir o Preview, mantendo `prod` como branch de produção.
2. Aguarde a Vercel concluir instalação e build. A Vercel cria um Preview para branches que não sejam a branch de produção.[2]
3. Abra a URL de Preview exibida no Dashboard.
4. Confira a lista de validação da próxima seção antes de promover qualquer versão.

Cada deployment representa o commit da branch selecionada. Confira o SHA no Dashboard antes de promovê-lo.

## 6. Checklist de validação do Preview

- A página carrega com título e descrição “Rota Livre”.
- O modal **Prepare sua viagem** tem um X: fechar o modal deixa a landing page acessível e o CTA permite reabri-lo.
- É possível fechar o modal sem conceder localização e continuar explorando destinos e capacidades.
- A busca manual de origem/destino funciona.
- A localização do navegador pede permissão e, se negada ou indisponível, a origem manual continua utilizável.
- Trocar carro/motocicleta, combustível, consumo, tanque, saída, preferência diurna e margem de chegada altera as estimativas correspondentes.
- As recomendações continuam selecionáveis quando o serviço de rota falha, mas não exibem distâncias inventadas.
- Os pedágios aparecem detalhados somente no corredor suportado. Fora dele, quantidade e tarifa são “não informadas”, não R$ 0.
- O botão de IA funciona apenas se `GROQ_API_KEY` estiver disponível para aquele ambiente; quando falha, o roteiro atual permanece.
- A pesquisa de veículo respeita ano/combustível e mantém campos manuais quando faltam dados oficiais; preços de postos mostram data e fonte, nunca cotação ao vivo.
- A localidade da origem aparece explicitamente, inclusive quando o GPS é usado.
- “Abrir rota” oferece Google Maps e Waze; movimento reduzido continua utilizável.
- O PDF contém rota, veículo, horários e custos conhecidos.
- No DevTools, confirme que não há chave Groq em HTML, JavaScript ou requests do navegador.

## 7. Colocar a versão em produção

Escolha uma destas opções:

### Opção recomendada: revisão por Pull Request

1. Abra um Pull Request de `main` para `prod` no GitHub.
2. Revise o Preview Deployment e os testes/build.
3. Faça merge em `prod` quando aprovar.
4. A Vercel cria Production Deployment a partir da branch de produção configurada, neste projeto `prod`.[2]

### Configurar o rastreamento de produção

Em **Project → Settings → Environments → Production → Branch Tracking**, selecione `prod` e salve. Commits futuros nessa branch serão publicados diretamente. A Vercel permite alterar a branch rastreada para produção.[2]

## 8. Domínio próprio

1. No projeto Vercel, abra **Settings → Domains**.
2. Adicione o domínio/subdomínio desejado.
3. Copie os registros DNS que a Vercel mostrar para esse domínio específico e configure-os no provedor DNS.
4. Aguarde a validação e o HTTPS antes de testar localização do navegador.

Não copie registros DNS de outro projeto: os valores corretos dependem do domínio e da configuração que a Vercel exibir na sua conta.

## 9. Atualizar chaves, variáveis ou código

- Para trocar `GROQ_API_KEY` ou outra variável, edite-a em **Settings → Environment Variables**, selecione os ambientes certos e salve.
- Inicie um novo deployment ou faça **Redeploy**; deployments anteriores continuam usando o conjunto de variáveis com que foram criados.[3]
- Para mudanças de código, faça push na branch: Preview para branches de teste e produção para a branch configurada.
- Confira **Deployments → Build Logs** para erro de build e os logs de função para falhas de IA/rotas. Não copie chaves, tokens ou valores secretos em Issues ou logs públicos.

## 10. Reverter uma versão

Em **Deployments**, encontre o deployment anterior que deseja restaurar, abra o menu de ações e escolha rollback/promoção para produção. A Vercel documenta deploys de Git, previews e rollbacks no fluxo de projetos conectados.[2] Depois da reversão, teste novamente o domínio e confirme qual deployment está marcado como atual.

## 11. Limites dos serviços públicos de mapa e rota

O geocoder padrão é o Nominatim público. Sua política limita o uso pesado a no máximo uma requisição por segundo e pede identificação adequada da aplicação; o serviço do projeto serializa buscas e envia User-Agent identificável. Evite autocomplete agressivo, buscas automáticas repetidas ou importações em massa.[5]

O roteador padrão é o servidor demo do OSRM. A política pública descreve o serviço como best-effort e sem garantias de disponibilidade/qualidade; ele não deve ser tratado como API de produção com SLA. O código envia um User-Agent identificável e a interface mantém as rotas como estimativas. Para tráfego relevante, configure uma instância própria ou um provedor com condições adequadas através de `ROUTING_API_BASE_URL`.[6]

O mapa usa os tiles padrão do OpenStreetMap com atribuição visível. A política oficial exige atribuição, respeito aos caches e proíbe downloads em massa/pré-carregamento offline dos tiles comunitários. Não adicione uma função de download offline usando `tile.openstreetmap.org`.[7]

## 12. Solução de problemas

### Build falha durante a instalação

- Confirme `Node.js Version = 22.x` e `Root Directory` na raiz.
- Confira os Build Logs e mantenha dependências importadas por `vite.config.ts` em `dependencies`, não em `devDependencies`, porque o install command usa `--omit=dev`.
- Rode localmente `npm run typecheck`, `npm test`, `npm run lint` e `npm run build` antes de enviar novas alterações.

### O Preview funciona, mas a IA não responde

- Verifique se `GROQ_API_KEY` está configurada para **Preview** e se o deployment foi recriado depois da alteração.
- Confirme o ID em `GROQ_MODEL` no catálogo atual da Groq.
- Consulte os logs da função; não coloque a chave no código, na URL ou no console do navegador.
- O FreeLLM do computador pessoal não é um fallback para usuários remotos da Vercel.

### Localização não aparece

- Abra o Preview/Production por HTTPS e permita a localização no navegador.
- Se a permissão for recusada ou o navegador não oferecer geolocalização, feche/abra **Editar viagem** e pesquise origem manualmente.
- Nenhuma coordenada GPS é requisito para explorar a página.

### Rota ou recomendações estão indisponíveis

- Tente novamente depois; os serviços públicos podem limitar ou interromper requests.
- Para uso contínuo, troque `GEOCODER_BASE_URL` e/ou `ROUTING_API_BASE_URL` por serviços sob sua responsabilidade, preservando o contrato de API esperado pelo projeto.
- Pedágios continuam desconhecidos fora do catálogo BR-040, mesmo que uma rota rodoviária tenha sido calculada.

### Alterei uma variável e nada mudou

- As variáveis valem para novos deployments. Faça um novo deployment/Redeploy depois de salvar as alterações.[3]

## Referências oficiais

As referências numeradas neste guia foram consultadas em 14 de dezembro de 2026.

## Sources

[1] https://vercel.com/docs/frameworks/full-stack/tanstack-start — TanStack Start on Vercel
[2] https://vercel.com/docs/deployments/git — Deploying Git repositories with Vercel
[3] https://vercel.com/docs/environment-variables/managing-environment-variables — Managing Vercel environment variables
[4] https://console.groq.com/docs/models — Groq supported models
[5] https://operations.osmfoundation.org/policies/nominatim — Nominatim usage policy
[6] https://github.com/Project-OSRM/osrm-backend/wiki/API-Usage-Policy — OSRM API usage policy
[7] https://operations.osmfoundation.org/policies/tiles — OpenStreetMap tile usage policy
