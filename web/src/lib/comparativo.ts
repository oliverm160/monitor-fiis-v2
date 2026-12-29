// Comparação da carteira com o IFIX e o CDI. Funções puras, testadas em comparativo.test.ts.
//
// Pergunta respondida: "se eu tivesse a carteira de hoje desde N meses atrás, quanto teria rendido
// (valorização + proventos recebidos, sem reinvestir), comparado com o IFIX e com o CDI?"
import type { FundoMercado, Indices } from "./mercado";

export type Ponto = { mes: string; carteira: number; ifix: number; cdi: number };

export type Comparativo = {
  pontos: Ponto[]; // base 100 no primeiro mês
  incluidos: string[];
  fora: string[]; // fundos sem cotação no início do período
  cdiEstimadoDesde: string | null; // meses sem CDI publicado usam a taxa do último mês conhecido
};

export function compararCarteira(
  posicoes: { ticker: string; cotas: number }[],
  porTicker: Map<string, FundoMercado>,
  indices: Indices,
  meses: number,
): Comparativo | null {
  const eixo = indices.ifix.map(([m]) => m);
  if (eixo.length < meses + 1 || posicoes.length === 0) return null;
  const janela = eixo.slice(-(meses + 1));
  const inicio = janela[0];
  const ifix = new Map(indices.ifix);
  const cdi = new Map(indices.cdi);
  const ultimoCdi = indices.cdi.at(-1);

  const incluidos: { cotas: number; preco: Map<string, number>; prov: Map<string, number> }[] = [];
  const nomes: string[] = [];
  const fora: string[] = [];
  for (const p of posicoes) {
    const f = porTicker.get(p.ticker);
    const preco = new Map(f?.historicoPreco ?? []);
    if (!f || !preco.has(inicio)) {
      fora.push(p.ticker);
      continue;
    }
    const prov = new Map<string, number>();
    for (const [d, v] of f.proventos) prov.set(d.slice(0, 7), (prov.get(d.slice(0, 7)) ?? 0) + v);
    incluidos.push({ cotas: p.cotas, preco, prov });
    nomes.push(p.ticker);
  }
  if (!incluidos.length) return null;

  // Preço de cada mês; mês sem negócio repete o anterior
  const ultimoPreco = incluidos.map((f) => f.preco.get(inicio)!);
  const valor0 = incluidos.reduce((s, f, i) => s + f.cotas * ultimoPreco[i], 0);
  let proventos = 0;
  let fatorCdi = 1;
  let cdiEstimadoDesde: string | null = null;
  const pontos: Ponto[] = [];
  janela.forEach((mes, k) => {
    if (k > 0) {
      incluidos.forEach((f, i) => {
        ultimoPreco[i] = f.preco.get(mes) ?? ultimoPreco[i];
        proventos += f.cotas * (f.prov.get(mes) ?? 0);
      });
      let taxa = cdi.get(mes);
      if (taxa === undefined && ultimoCdi) {
        taxa = ultimoCdi[1];
        cdiEstimadoDesde ??= mes;
      }
      fatorCdi *= 1 + (taxa ?? 0) / 100;
    }
    const valor = incluidos.reduce((s, f, i) => s + f.cotas * ultimoPreco[i], 0);
    pontos.push({
      mes,
      carteira: ((valor + proventos) / valor0) * 100,
      ifix: (ifix.get(mes)! / ifix.get(inicio)!) * 100,
      cdi: fatorCdi * 100,
    });
  });
  return { pontos, incluidos: nomes, fora, cdiEstimadoDesde };
}
