// Simulações de investimento em um fundo. Funções puras, testadas em simulacao.test.ts.
// Premissas: preço da cota e provento mensal constantes (sem valorização nem queda),
// proventos isentos de IR para pessoa física, cotas sempre inteiras.

export type Compra = { cotas: number; gasto: number; sobra: number; rendaMensal: number };

/** Quantas cotas um valor compra e quanto elas rendem por mês. */
export function simularCompra(valor: number, preco: number, proventoMensal: number): Compra {
  if (!(preco > 0) || !(valor > 0)) return { cotas: 0, gasto: 0, sobra: Math.max(valor, 0), rendaMensal: 0 };
  const cotas = Math.floor(valor / preco + 1e-9);
  return { cotas, gasto: cotas * preco, sobra: valor - cotas * preco, rendaMensal: cotas * proventoMensal };
}

/** Quantas cotas (e quanto dinheiro) são precisos para uma renda mensal desejada. */
export function metaDeRenda(rendaDesejada: number, preco: number, proventoMensal: number, cotasAtuais = 0) {
  if (!(proventoMensal > 0) || !(rendaDesejada > 0)) return null;
  const cotas = Math.ceil(rendaDesejada / proventoMensal - 1e-9);
  const faltam = Math.max(cotas - cotasAtuais, 0);
  return { cotas, faltam, investimento: faltam * preco };
}

export type PontoProjecao = {
  ano: number;
  cotas: number;
  investidoDoBolso: number; // soma do valor inicial e dos aportes
  patrimonio: number; // cotas x preço
  rendaMensal: number;
  proventosRecebidos: number; // total recebido no período
};

/**
 * Projeção mês a mês, comprando cotas com o aporte e (se escolhido) com os proventos.
 * O dinheiro que não completa uma cota fica guardado para o mês seguinte.
 */
export function projetar(opcoes: {
  preco: number;
  proventoMensal: number;
  valorInicial: number;
  aporteMensal: number;
  anos: number;
  reinvestir: boolean;
}): PontoProjecao[] {
  const { preco, proventoMensal, valorInicial, aporteMensal, anos, reinvestir } = opcoes;
  if (!(preco > 0) || anos <= 0) return [];
  let caixa = Math.max(valorInicial, 0);
  let cotas = 0;
  let doBolso = Math.max(valorInicial, 0);
  let recebidos = 0;
  const comprar = () => {
    const n = Math.floor(caixa / preco + 1e-9);
    cotas += n;
    caixa -= n * preco;
  };
  comprar();
  const pontos: PontoProjecao[] = [
    { ano: 0, cotas, investidoDoBolso: doBolso, patrimonio: cotas * preco, rendaMensal: cotas * proventoMensal, proventosRecebidos: 0 },
  ];
  for (let mes = 1; mes <= anos * 12; mes++) {
    const provento = cotas * proventoMensal;
    recebidos += provento;
    if (reinvestir) caixa += provento;
    caixa += Math.max(aporteMensal, 0);
    doBolso += Math.max(aporteMensal, 0);
    comprar();
    if (mes % 12 === 0)
      pontos.push({
        ano: mes / 12,
        cotas,
        investidoDoBolso: doBolso,
        patrimonio: cotas * preco,
        rendaMensal: cotas * proventoMensal,
        proventosRecebidos: recebidos,
      });
  }
  return pontos;
}

// ---------- Carteira inteira ----------
// Na carteira não dá para contar cotas de cada fundo: usa o rendimento médio dela
// (renda mensal ÷ patrimônio) e supõe que aportes e proventos rendem o mesmo.

export type PontoRenda = { mes: number; patrimonio: number; rendaMensal: number; doBolso: number };

/** Evolução mês a mês da carteira com aporte mensal e, se escolhido, reinvestindo os proventos. */
export function projetarCarteira(o: { patrimonio: number; rendaMensal: number; aporteMensal: number; meses: number; reinvestir: boolean }): PontoRenda[] {
  if (!(o.patrimonio > 0) || !(o.rendaMensal >= 0)) return [];
  const taxa = o.rendaMensal / o.patrimonio; // rendimento por mês
  let patrimonio = o.patrimonio;
  let doBolso = 0;
  const pontos: PontoRenda[] = [{ mes: 0, patrimonio, rendaMensal: patrimonio * taxa, doBolso }];
  for (let mes = 1; mes <= o.meses; mes++) {
    const aporte = Math.max(o.aporteMensal, 0);
    patrimonio += aporte + (o.reinvestir ? patrimonio * taxa : 0);
    doBolso += aporte;
    pontos.push({ mes, patrimonio, rendaMensal: patrimonio * taxa, doBolso });
  }
  return pontos;
}

/** Quantos meses até a renda mensal chegar à meta (null se não chega em 50 anos). */
export function mesesAteMeta(o: { patrimonio: number; rendaMensal: number; aporteMensal: number; reinvestir: boolean; meta: number }): number | null {
  if (o.rendaMensal >= o.meta) return 0;
  const pontos = projetarCarteira({ ...o, meses: 600 });
  const i = pontos.findIndex((p) => p.rendaMensal >= o.meta);
  return i >= 0 ? pontos[i].mes : null;
}

/** "2 anos e 3 meses" */
export function formatarPrazo(meses: number): string {
  const a = Math.floor(meses / 12);
  const m = meses % 12;
  const partes = [a ? `${a} ${a === 1 ? "ano" : "anos"}` : "", m ? `${m} ${m === 1 ? "mês" : "meses"}` : ""].filter(Boolean);
  return partes.join(" e ") || "agora";
}
