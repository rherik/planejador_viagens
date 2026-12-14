# Integração de IA, veículos e PDF para o roteiro

Data: 2026-12-14
Branch: `feature/ai-itinerary-pdf`
Status: proposta para revisão antes da implementação

## Objetivo

Permitir que o usuário ajuste itens a levar, paradas/desvios e pernoites entre as localidades já cadastradas no roteiro, escolha um veículo e gere um resumo curto em PDF. Preservar o roteiro base caso nenhum serviço de IA esteja disponível.

## Fluxo

1. A interface coleta preferências, veículo, combustível, consumo, capacidade do tanque, reserva, preço por litro e custos de estadia opcionais.
2. Uma `createServerFn` POST valida o payload com Zod, restringe paradas aos IDs cadastrados e calcula gastos/autonomia em código determinístico.
3. O servidor tenta a API xAI/Grok usando `XAI_API_KEY` e o endpoint Responses. Envia somente os dados necessários, com `store: false`, limite de saída e chamada apenas após ação explícita do usuário.
4. Se xAI estiver sem chave, indisponível, limitado ou responder com erro, o servidor tenta uma única vez o modelo local em `http://127.0.0.1:3002/v1/chat/completions`. Usar uma credencial local independente (`LOCAL_LLM_API_KEY`, se exigida); nunca encaminhar `XAI_API_KEY` ao serviço local. Configurar `LOCAL_LLM_MODEL` ou detectar o modelo pelo endpoint compatível, quando autorizado.
5. A resposta do modelo é validada novamente. O modelo sugere texto e organização do plano; não define distâncias, custos ou disponibilidade de hospedagem. O mapa, os cálculos e o PDF usam o objeto validado produzido pelo servidor.

## Veículo e despesas

- Perfis iniciais: Himalayan 411 (valores atuais do roteiro) e um perfil editável rotulado, por exemplo, Honda Civic.
- Para cada perfil, permitir editar classe (moto/carro), combustível, consumo em km/L, capacidade do tanque, reserva utilizável e preço por litro. Não preencher automaticamente dados do Civic sem ano/versão/combustível confirmados.
- Recalcular litros, custo de combustível, autonomia útil e paradas de abastecimento a partir desses valores.
- Ajustar pedágios por classe apenas quando houver tarifa estruturada no trecho; tarifa ausente deve aparecer como não informada, nunca como R$ 0. Somar hospedagem somente quando o usuário informar valor. Separar valores estimados dos informados pelo usuário.
- Manter perfis no navegador (localStorage); não adicionar conta ou banco de dados.

## Interface, falhas e PDF

- Formulário de preferências com itens/checklist, filtros de paradas, pernoite e perfil de veículo; botão explícito “Recalcular roteiro”.
- Estados visíveis: processando; resultado do Grok; fallback local utilizado; e indisponibilidade total com instrução para conferir a chave/servidor e sem apagar o roteiro anterior.
- Mensagens de usuário não devem revelar chave, cabeçalhos ou stack trace. Logs do servidor registram apenas provedor, status e correlação não sensível.
- PDF sucinto, com veículo e parâmetros, roteiro/paradas, checklist, despesas discriminadas, estadias/links, ressalvas de estimativa e aviso de dados não confirmados.

## Segurança e custos

- Segredos apenas no ambiente do servidor; nunca em `VITE_`, no bundle ou no PDF.
- As chamadas de xAI são disparadas pelo usuário, limitadas, sem retry em loop; a tentativa local é no máximo uma por recálculo.
- A documentação xAI informa que a API registra uso e processa cobrança no nível da equipe. Não assumir que a chave ou o plano Grok Chat tornam a inferência API gratuita.
- A documentação de Responses diz que respostas novas ficam armazenadas 30 dias por padrão; pedir `store: false` explicitamente.

## Validação e testes

- Unit tests para schema, whitelist de paradas, cálculo de combustível/autonomia/paradas e despesas por classe.
- Testes de fallback: xAI sucesso; xAI falha + local sucesso; ambos falham; nenhuma chave; resposta malformada; limite/quota.
- Não fazer chamadas reais ao modelo nos testes automatizados; testar providers com fetch simulado. Validar chave real apenas com a credencial do ambiente, sem imprimi-la, e com uma requisição mínima autorizada.
- Verificar mobile, atualização do mapa, mensagem de fallback/indisponibilidade, PDF baixado e build de produção.

## Observações do ambiente nesta revisão

- A branch local está em `feature/ai-itinerary-pdf`, baseada no snapshot `217d353`.
- `XAI_API_KEY`, `GROK_API_KEY` e `GROQ_API_KEY` não estão disponíveis no ambiente do processo nem via carregamento silencioso do `.env`; portanto, a chave informada pelo usuário ainda não pôde ser validada. Não expor nem pedir a chave no chat.
- `127.0.0.1:3002` aceita conexão, mas `/v1/models` responde HTTP 401 `Invalid API key`; `/health` retorna HTML da aplicação, não um health endpoint. A integração local precisa da credencial correta e confirmação do modelo/endpoint compatível antes de validar uma geração real.
- A configuração local do fallback funciona apenas quando o servidor web e o modelo estão no mesmo host/rede; `localhost` em uma implantação remota apontaria para a própria máquina da implantação.

## Revisão de consistência

- O LLM não é fonte de dados para distância, tarifa ou hotel; esses campos vêm de cálculo/entrada estruturada.
- A escolha do veículo altera explicitamente autonomia e consumo, e altera pedágio apenas com tarifa existente.
- O mesmo resultado validado alimenta mapa e PDF; indisponibilidade não substitui o roteiro base.
- Falta credencial xAI acessível e o endpoint local está autenticado sem credencial visível, então a validação de ambos depende de configuração segura do ambiente.

## Referências oficiais consultadas

- xAI, “Responses | Inference API - REST API Reference” (endpoint, autenticação, modelo de exemplo e retenção de respostas).
- xAI, “FAQ - API team management” (nível da equipe para uso e cobrança da API).
