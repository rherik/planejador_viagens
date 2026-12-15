# IA, veículos, pedágios e PDF do roteiro

Data: 2026-12-14
Branch: `feature/ai-itinerary-pdf`
Status: aprovado para implementação

## Objetivo

Permitir personalizar paradas, estadias e itens a levar entre as localidades cadastradas; escolher moto ou carro e editar os parâmetros do veículo; recalcular combustível, autonomia, abastecimentos, pedágios e total conhecido; recalcular uma explicação curta com IA; baixar um resumo em PDF. Se ambos os provedores de IA falharem, preservar o roteiro base e explicar isso na interface.

## Dados e cálculos determinísticos

- Distância-base aproximada do percurso: 1.160 km, já definida no roteiro.
- Perfil Himalayan 411: motocicleta, gasolina, tanque 15 L, 11 L utilizáveis e consumo inicial conservador de 26 km/L; valores editáveis.
- Perfil de carro, rotulado inicialmente “Honda Civic”: valores de consumo/tanque/reserva são editáveis e explicitamente apresentados como parâmetros de simulação, não especificações de um ano/versão.
- Calcular litros, custo de combustível, autonomia útil, número de abastecimentos após saída com tanque cheio, pedágios e total estimado. O total soma combustível + pedágios + hospedagem somente quando o usuário informar valor; itens desconhecidos não viram R$ 0 silenciosamente.
- Categoria de pedágio: motocicleta isenta; automóvel comum de 2 eixos, categoria 1. Reboque e veículos comerciais ficam fora do escopo inicial e são sinalizados como não suportados.
- Para a rota Rio–Brasília pela BR-040, registrar 13 praças em ordem de viagem: 3 Elovias, 3 EPR Via Mineira e 7 Via Cristais. A praça Simão Pereira em cobrança free-flow substitui a praça física anterior; não contar as duas.
- Tarifas de automóvel categoria 1: Elovias — Xerém R$ 21,00, Areal R$ 21,00, Simão Pereira R$ 21,00; EPR Via Mineira — Barbacena, Conselheiro Lafaiete e Itabirito R$ 13,60 cada; Via Cristais — Capim Branco R$ 12,10, Curvelo R$ 12,20, Felixlândia R$ 12,40, São Gonçalo do Abaeté R$ 12,20, João Pinheiro R$ 12,30, Lagoa Grande R$ 12,50, Paracatu R$ 16,60. Total atual modelado para automóvel: 13 praças pagas, R$ 194,10. Motocicleta: 13 praças atravessadas, isenção informada para as três concessões e total R$ 0,00.
- Manter em cada grupo de tarifas a fonte oficial e a data de vigência/consulta. Na UI e no PDF expor o link, a categoria assumida e um aviso para reconfirmar tarifas antes da viagem.
- A IA nunca calcula distância, preço de combustível, tarifa, número de praças ou disponibilidade de hotel. Esses valores vêm de código e dados versionados; a IA só resume/recomenda dentro da lista de paradas permitidas.

## IA, privacidade e erros

- Provedor primário: Groq Chat Completions, `GROQ_API_KEY`, `GROQ_MODEL` configurável (padrão `qwen/qwen3.8-27b`). Usar JSON mode e validar toda resposta com Zod.
- Fallback único: endpoint OpenAI-compatible `http://127.0.0.1:3002/v1/chat/completions`, modelo configurável `LOCAL_LLM_MODEL` (padrão `auto`) e segredo independente `LOCAL_LLM_API_KEY`. Nunca enviar a chave Groq ao endpoint local.
- Em desenvolvimento, copiar apenas `GROQ_API_KEY`, `GROQ_MODEL`, `LOCAL_LLM_API_KEY` e `LOCAL_LLM_MODEL` do carregamento Vite `.env` para o processo servidor; nunca expor essas variáveis via `VITE_` ou bundle. Em produção, usar segredos do ambiente do servidor.
- Solicitações são iniciadas por botão, com limite global curto, timeout e no máximo uma tentativa em cada provedor. Respostas de usuário limitadas em tamanho.
- Mostrar estado do provedor usado; se ambos falharem, exibir mensagem acionável e manter roteiro/custos atuais. Não revelar credenciais, cabeçalhos, corpo bruto do provedor ou stack trace.
- O PDF é gerado no navegador com dados já validados, sem nova chamada de IA.

## Interface

- Card de personalização com veículo/classe, combustível, consumo, tanque, reserva, preço por litro, paradas opcionais, cidade de pernoite, orçamento informado, itens a levar e observações do usuário.
- Botão explícito “Recalcular com IA”. Resultado identifica se veio da Groq ou do fallback local.
- Painel de custos com combustível, pedágios, hospedagem informada e total conhecido; tabela com as 13 praças, tarifas de moto/carro e fontes oficiais.
- Botão para baixar PDF com roteiro, veículo/parâmetros, lista de paradas, itens, pedágios discriminados, custos e avisos.

## Testes

- Testes unitários para tarifa/count/classificação, combustível/autonomia/abastecimentos, soma dos custos, schema/whitelist e fallback Groq→local, indisponibilidade total e respostas inválidas.
- Testes automatizados usam `fetch` simulado; não gerar tráfego real nem consumir quota.
- Verificar com browser que seleção de Honda Civic e Himalayan recalcula custos, que a tabela mostra 13 praças, que estados de erro/fallback são legíveis, e que o PDF baixado contém veículo, pedágios e total.
- Executar typecheck, testes, lint dos arquivos tocados, build e QA em viewport desktop/mobile.

## Observações da credencial e provedores

- A chave `GROQ_API_KEY` e `LOCAL_LLM_API_KEY` foram validadas por GET `/models` (HTTP 200); isso confirma autenticação/listagem, não uma geração de texto.
- O carregador Vite de desenvolvimento encontra ambas as variáveis no `.env`; `process.env` do Node não as recebe automaticamente. A configuração de desenvolvimento deve fazer a ponte somente do lado servidor.
- O endpoint em `localhost:3002` lista `auto`, `fusion` e nomes de modelos Claude. Isso não prova execução local de hardware; não assumir custo zero para esse proxy.

## Referências oficiais para tarifas

- ANTT, tarifas Elovias e autorização do free-flow Simão Pereira.
- ANTT, tarifa EPR Via Mineira e localização das três praças.
- ANTT, tarifa Via Cristais vigente em setembro de 2026 e localização das praças.
