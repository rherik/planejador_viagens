import { createFileRoute, Link } from "@tanstack/react-router";
import { publicPageHead } from "@/lib/seo";

export const Route = createFileRoute("/guia-planejamento")({
  head: () => publicPageHead("/guia-planejamento", "Como planejar uma viagem de carro ou moto | Rota Livre", "Aprenda a calcular combustível, pedágio, autonomia, paradas e orçamento de uma viagem rodoviária com exemplos e fontes públicas."),
  component: PlanningGuide,
});

function PlanningGuide() {
  return <main className="mx-auto max-w-3xl px-4 py-10 text-fg sm:px-8">
    <nav aria-label="Navegação" className="mb-7 text-sm"><Link to="/" className="text-primary underline">Rota Livre — planejador</Link> / Guia de viagem</nav>
    <h1 className="font-display text-4xl leading-tight sm:text-5xl">Como planejar uma viagem de carro ou moto</h1>
    <p className="mt-4 text-muted">Organize a rota, estime as despesas e defina paradas antes de sair. Este guia explica como interpretar os indicadores do Rota Livre e conferir os dados que afetam sua viagem.</p>
    <nav aria-label="Nesta página" className="my-7 rounded-2xl border border-line bg-surface p-5 text-sm">
      <a className="block py-2 underline" href="#combustivel">Calcular gasto de combustível</a>
      <a className="block py-2 underline" href="#autonomia">Calcular autonomia e abastecimento</a>
      <a className="block py-2 underline" href="#pedagio">Conferir pedágios</a>
      <a className="block py-2 underline" href="#paradas">Planejar paradas e horários</a>
      <a className="block py-2 underline" href="#orcamento">Estimar o orçamento total</a>
    </nav>
    <section id="combustivel" className="scroll-mt-6 border-t border-line py-6">
      <h2 className="font-display text-2xl">Como calcular o gasto de combustível da viagem?</h2>
      <p className="mt-3 text-muted">Divida a distância em quilômetros pelo consumo médio em km/l para estimar os litros necessários. Multiplique o resultado pelo preço por litro. Uma viagem de 600 km, com consumo de 12 km/l e combustível a R$ 6,00, exige cerca de 50 litros e custa R$ 300,00 em combustível. Os números são apenas um exemplo.</p>
      <p className="mt-3 text-muted">Use o consumo real de estrada do seu veículo. Carga, velocidade, relevo e condições de tráfego podem alterar a média. Consulte os <a href="https://www.gov.br/anp/pt-br/assuntos/precos-e-defesa-da-concorrencia/precos/levantamento-de-precos-de-combustiveis-ultimas-semanas-pesquisadas" className="underline text-primary">levantamentos de preços da ANP</a> e confirme os valores no posto.</p>
    </section>
    <section id="autonomia" className="scroll-mt-6 border-t border-line py-6">
      <h2 className="font-display text-2xl">Autonomia: quando abastecer na estrada?</h2>
      <p className="mt-3 text-muted">A autonomia teórica é a capacidade do tanque multiplicada pelo consumo médio. Para planejar uma parada, considere apenas o combustível utilizável, a reserva indicada pelo fabricante e uma margem de segurança. Não espere a reserva acabar, principalmente em trechos com poucos postos. Confira ano, versão e combustível do veículo antes de usar especificações pesquisadas por IA.</p>
    </section>
    <section id="pedagio" className="scroll-mt-6 border-t border-line py-6">
      <h2 className="font-display text-2xl">Como descobrir os pedágios no caminho?</h2>
      <p className="mt-3 text-muted">Confira a rota efetiva, a classe do veículo, o sentido de cobrança, a vigência da tarifa e a existência de cobrança eletrônica. O planejador procura possíveis praças federais próximas ao trajeto e incorpora tarifas verificadas quando disponíveis. A cobertura de tarifas estaduais, sentidos e free flow ainda é parcial; um valor desconhecido não significa isenção.</p>
      <p className="mt-3 text-muted">Consulte a <a href="https://dados.antt.gov.br/pt_BR/dataset/praca-de-pedagio" className="text-primary underline">base de praças da ANTT</a> e as concessionárias responsáveis. Motocicletas são isentas apenas em determinadas concessões. Some separadamente as tarifas não identificadas pelo sistema.</p>
    </section>
    <section id="paradas" className="scroll-mt-6 border-t border-line py-6">
      <h2 className="font-display text-2xl">Organize as paradas e o horário de chegada</h2>
      <p className="mt-3 text-muted">Considere abastecimento, alimentação, descanso e pernoite. Classifique cada parada no planejador e ajuste as preferências de saída e margem de tempo. Planeje pausas compatíveis com as necessidades dos viajantes; os horários são estimativas, não incluem trânsito em tempo real e não substituem decisões seguras na estrada.</p>
    </section>
    <section id="orcamento" className="scroll-mt-6 border-t border-line py-6">
      <h2 className="font-display text-2xl">Quanto custa a viagem completa?</h2>
      <p className="mt-3 text-muted">Some combustível, pedágios, hospedagem, alimentação, estacionamento, passeios e despesas extras. No orçamento inteligente, valores conhecidos aparecem no gráfico por categoria; valores não informados ficam fora do total. Divida o total pelo número de viajantes se as despesas forem compartilhadas igualmente. Confira o subtotal e exporte o PDF para levar o planejamento.</p>
    </section>
    <Link to="/" className="mt-5 inline-flex min-h-12 items-center rounded-full bg-primary px-5 font-semibold text-primary-ink">Abrir planejador de viagem</Link>
  </main>;
}
