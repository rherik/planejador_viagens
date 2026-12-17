import { Link } from "@tanstack/react-router";

const capabilities = [
  {
    number: "01",
    title: "Comece de onde fizer sentido",
    description:
      "Use a localização do navegador com sua permissão ou pesquise uma origem e um destino. As sugestões de viagem consideram a origem disponível e a preferência por dirigir de dia.",
  },
  {
    number: "02",
    title: "Planeje para o seu veículo e horário",
    description:
      "Escolha carro ou motocicleta, ajuste consumo, tanque e preço do combustível, informe a saída e defina se quer viajar somente durante o dia ou acrescentar mais tempo ao plano.",
  },
  {
    number: "03",
    title: "Entenda o percurso e os custos",
    description:
      "Veja a rota rodoviária, distância, pausas e chegada mínima ou planejada. O orçamento reúne combustível, pedágios com tarifa conhecida, hospedagem, alimentação, estacionamento, passeios e extras que você informar; valores desconhecidos ficam fora do total.",
  },
  {
    number: "04",
    title: "Personalize e leve o plano com você",
    description:
      "Adicione paradas e classifique-as como pernoite, abastecimento, comida ou atenção. Use a IA opcional, marque sua checklist e baixe o roteiro e o gráfico de orçamento em PDF.",
  },
];

export function ProjectOverview({ collapsed = false }: { collapsed?: boolean }) {
  return (
    <details id="sobre-o-projeto" aria-label="Sobre o Rota Livre" className="border-t border-line bg-surface" open={!collapsed}>
      <summary className="mx-auto flex min-h-14 max-w-7xl cursor-pointer items-center px-4 text-sm font-semibold text-fg sm:px-8">Sobre o Rota Livre · Um plano de estrada, não um pacote turístico</summary>
    <section
      className="scroll-mt-28 border-y border-line bg-surface px-4 py-12 sm:px-8 sm:py-16"
      aria-labelledby="project-overview-title"
    >
      <div className="mx-auto grid max-w-7xl gap-10 lg:grid-cols-[minmax(260px,0.75fr)_minmax(0,1.25fr)] lg:gap-16">
        <div className="self-start lg:sticky lg:top-36">
          <p className="text-xs font-semibold uppercase tracking-[0.18em] text-primary">
            Um plano de estrada, não um pacote turístico
          </p>
          <h2 id="project-overview-title" className="mt-3 max-w-lg font-display text-3xl leading-tight sm:text-4xl">
            O Rota Livre organiza a viagem. As escolhas continuam sendo suas.
          </h2>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted sm:text-base">
            Rota Livre é um planejador pessoal de viagens rodoviárias para quem viaja de carro ou moto. Ele transforma seu percurso e suas preferências em um roteiro editável, com recomendações, estimativas e um resumo para levar na estrada.
          </p>
          <p className="mt-4 max-w-xl text-sm leading-relaxed text-muted">
            Não somos uma agência: não vendemos pacotes, passagens ou reservas de hotéis. Você controla o destino, as paradas, os dados do veículo e o ritmo da viagem.
          </p>
          <Link to="/guia-planejamento" className="mt-5 block text-sm font-semibold text-primary underline">Guia: como calcular combustível, pedágios e orçamento de viagem</Link>
          <a
            href="#destinations-title"
            className="mt-5 inline-flex min-h-11 items-center text-sm font-semibold text-primary underline decoration-primary/50 underline-offset-4 hover:decoration-primary"
          >
            Explorar ideias de destino <span aria-hidden className="ml-2">↓</span>
          </a>
        </div>

        <ol className="divide-y divide-line border-y border-line">
          {capabilities.map((item) => (
            <li key={item.number} className="grid gap-2 py-5 sm:grid-cols-[3.5rem_minmax(0,1fr)] sm:gap-4 sm:py-6">
              <span className="font-display text-lg text-primary">{item.number}</span>
              <div>
                <h3 className="font-display text-xl sm:text-2xl">{item.title}</h3>
                <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{item.description}</p>
              </div>
            </li>
          ))}
        </ol>
      </div>

      <div className="mx-auto mt-10 grid max-w-7xl gap-3 border-t border-line pt-6 sm:grid-cols-[minmax(180px,0.4fr)_minmax(0,1fr)]">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-caution">Limites importantes</p>
        <p className="max-w-4xl text-xs leading-relaxed text-muted sm:text-sm">
          Distância, pausas e horários são estimativas — não há trânsito ao vivo nem navegação curva a curva. A consulta de praças federais utiliza dados da ANTT quando disponíveis; a cobertura de tarifas é parcial, e proximidade da praça não garante cobrança. Valores desconhecidos não são tratados como gratuitos. Preços de combustível e demais despesas devem ser conferidos. A IA sugere a organização, mas não calcula valores nem substitui a conferência do roteiro.
        </p>
      </div>
    </section>
    </details>
  );
}
