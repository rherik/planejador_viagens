# Planejamento interativo da rota

- Configure origem, destino, veículo e horário em “Prepare sua viagem”. Marca/modelo/versão não deve conter o ano; use “Ano do modelo” para a busca de especificações e “Ano de fabricação” apenas para conferência. Trocar nome, classe ou ano invalida consumo e tanque anteriores; informe valores válidos ou busque fontes oficiais antes de retomar a estimativa de combustível.
- Adicione até oito paradas personalizadas antes de salvar ou use “Paradas no percurso” depois. A ordem escolhida é preservada no armazenamento local. A rota e os custos são recalculados; coordenadas GPS do dispositivo não são armazenadas.
- Quando a rota está configurada, estatísticas e previsões ficam em destaque, enquanto as recomendações e a apresentação do projeto ficam recolhidas no fim da página. O mapa pode ocupar a tela toda e fechar com Escape. Consultas em andamento exibem uma tela bloqueante; falhas liberam o formulário para correção ou nova tentativa.
- A previsão consulta Open-Meteo no servidor para até cinco pontos da geometria rodoviária (saída, parte do percurso e chegada), nas horas aproximadas de passagem. Só existe para datas dentro da janela de até 16 dias; horários, chuvas e temperaturas são estimativas. A API gratuita é para uso não comercial e requer atribuição. Se o uso do site se tornar comercial, contrate a licença apropriada antes de manter a integração.

## Google Maps e preços de postos

A opção atual “Abrir rota” usa Maps URLs, sem credencial Google. Não há API Google Places ligada ao planejador. Places Text Search (New) pode buscar estabelecimentos próximos de uma polilinha e alguns postos oferecem `fuelOptions.fuelPrices` com data `updateTime`, mas são os últimos valores conhecidos, sem garantia de cobertura ou preço atual no Brasil. Os termos proíbem combinar conteúdo obtido pela Places API (New) com o mapa Leaflet/OpenStreetMap presente na página. Há uma exceção específica para o Places UI Kit, sujeita a regras próprias de atribuição e uso; ela não autoriza simplesmente transferir resultados da API para o Leaflet. Uma integração distinta exigiria faturamento autorizado, quota, atribuição, teste de cobertura, desenho compatível com as regras Google e avaliação de custos. A ANP oferece levantamento semanal amostral; também não representa preço instantâneo de todos os postos.

Referências oficiais:

- https://developers.google.com/maps/documentation/places/web-service/search-along-route
- https://developers.google.com/maps/documentation/places/web-service/reference/rest/v1/places
- https://cloud.google.com/maps-platform/terms/maps-service-terms
- https://developers.google.com/maps/billing-and-pricing/pricing
- https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas/
- https://open-meteo.com/en/docs
- https://open-meteo.com/en/terms

## Verificação local

```bash
npm run typecheck
npm test
npm run lint
node --test src/components/trip-frontend.browser.test.mjs src/components/trip-route-map.browser.test.mjs
```

Os testes de navegador usam respostas sintéticas e não demonstram cobertura comercial de postos, preço em tempo real ou previsão meteorológica observada na viagem.
