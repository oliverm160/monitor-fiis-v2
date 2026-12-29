import { describe, expect, it } from "vitest";
import { analisarAcao, analisarEtfs, indicadores, momentoEtf } from "./acoes";
import type { AtivoBolsa } from "./bolsa";
import { categoriaEtf, conferirAcoes, escolherAtivos, limparPrecos } from "./bolsa";

const hoje = new Date("2026-12-29T12:00:00Z");
const meses = (n: number, preco: (i: number) => number): [string, number][] =>
  Array.from({ length: n }, (_, i) => {
    const d = new Date(Date.UTC(2026, 11 - (n - 1 - i), 1));
    return [d.toISOString().slice(0, 7), preco(i)];
  });
// Dividendo de R$ 1 em junho de cada ano, de 2022 a 2026
const divs: [string, number][] = [2022, 2023, 2024, 2025, 2026].map((a) => [`${a}-06-15`, 1]);

const boa: AtivoBolsa = {
  ticker: "BOAA3",
  nome: "BOA S.A.",
  tipo: "acao",
  setor: "Energia Elétrica",
  preco: 12,
  volume: 50e6,
  precos: meses(60, () => 12),
  dividendos: divs,
  // 1 bi de ações, lucro de R$ 2 bi (LPA 2), patrimônio de R$ 10 bi (VPA 10), dívida líquida de R$ 2 bi
  balanco: { dataRef: "2026-09-30", lucro12m: 2e9, lucrosAnuais: [["2024", 1.8e9], ["2025", 2e9]], dividendos12m: 1e9, dividendosAnuais: [["2024", 1e9], ["2025", 1e9]], pl: 10e9, dividaLiquida: 2e9, financeira: false, acoes: 1e9, acoesPorPapel: 1, empresa: "BOA" },
};

describe("indicadores de ações", () => {
  it("DY, Bazin, Graham, P/L, P/VP, ROE e dívida", () => {
    const i = indicadores(boa, hoje);
    expect(i.dy12m).toBeCloseTo(8.33, 1);
    expect(i.anosPagando).toBe(5);
    expect(i.precoTetoBazin).toBeCloseTo(16.67, 1); // R$ 1 por ano / 6%
    expect(i.precoJustoGraham).toBeCloseTo(Math.sqrt(22.5 * 2 * 10), 5);
    expect(i.pl).toBe(6);
    expect(i.pvp).toBe(1.2);
    expect(i.roe).toBe(20);
    expect(i.dividaPl).toBe(0.2);
    expect(i.payout).toBe(50);
  });

  it("histórico do Yahoo incompleto: usa os dividendos pagos do balanço", () => {
    const i = indicadores({ ...boa, dividendos: [["2022-06-15", 1]], balanco: { ...boa.balanco!, dividendos12m: 1.2e9 } }, hoje);
    expect(i.dividendosDoBalanco).toBe(true);
    expect(i.dividendos12m).toBeCloseTo(1.2, 5);
    expect(i.precoTetoBazin).toBeCloseTo(((1.2 + 1 + 1) / 3) / 0.06, 3);
  });

  it("unit: LPA por papel com 3 ações em cada unit", () => {
    const i = indicadores({ ...boa, balanco: { ...boa.balanco!, acoesPorPapel: 3 } }, hoje);
    expect(i.lpa).toBe(6);
    expect(i.pl).toBe(2);
  });
});

describe("indicação", () => {
  it("empresa sólida, barata e pagadora: Comprar e bom momento", () => {
    const r = analisarAcao(boa, hoje);
    expect(r.indicacao).toBe("Comprar");
    expect(r.bomMomento).toBe(true);
    expect(r.precoAlvo).toBeCloseTo(16.67, 1);
  });
  it("acima do preço-teto: Comprar, mas sem bom momento", () => {
    const r = analisarAcao({ ...boa, preco: 20, precos: meses(60, () => 20) }, hoje);
    expect(r.bomMomento).toBe(false);
  });
  it("prejuízo ou dívida muito alta: Evitar", () => {
    expect(analisarAcao({ ...boa, balanco: { ...boa.balanco!, lucro12m: -1e9 } }, hoje).indicacao).toBe("Evitar");
    expect(analisarAcao({ ...boa, balanco: { ...boa.balanco!, dividaLiquida: 25e9 } }, hoje).indicacao).toBe("Evitar");
  });
});

describe("ETFs", () => {
  const etf = (ticker: string, setor: string, volume: number, n = 60): AtivoBolsa => ({ ticker, nome: ticker, tipo: "etf", setor, preco: 80 + n - 1, volume, precos: meses(n, (i) => 80 + i), dividendos: [], balanco: null });
  it("o indicado da categoria é o mais negociado com 3 anos de histórico", () => {
    const r = analisarEtfs([etf("BOVA11", "Ações Brasil", 200e6), etf("BOVX11", "Ações Brasil", 5e6), etf("NOVO11", "Ações Brasil", 500e6, 12)], hoje);
    expect(r.filter((e) => e.indicado).map((e) => e.ticker)).toEqual(["BOVA11"]);
    expect(r.find((e) => e.ticker === "NOVO11")!.motivos.some((m) => m.texto.startsWith("Pouco histórico"))).toBe(true);
    expect(momentoEtf(r[0])?.bom).toBe(false); // subiu: acima da média
  });
  it("categoria pelo nome e escolha por volume", () => {
    expect(categoriaEtf("ABCD11", "IT NOW IMA-B")).toBe("Renda fixa");
    expect(categoriaEtf("ABCD11", "ISHARES S&P 500")).toBe("Exterior");
    const e = escolherAtivos(
      [
        { stock: "PETR4", close: 40, volume: 1e7, subType: "stock" },
        { stock: "RAIZ44", close: 0.2, volume: 9e9, subType: "unit" },
        { stock: "WEGE3", close: 50, volume: 1e6, subType: "stock" },
      ],
      [
        { stock: "BOVA11", close: 160, volume: 1e6, subType: "etf" },
        { stock: "HGLG11", close: 150, volume: 1e6, subType: "fii" },
      ],
    );
    expect(e.acoes.map((a) => a.ticker)).toEqual(["PETR4", "WEGE3"]);
    expect(e.etfs.map((a) => a.ticker)).toEqual(["BOVA11"]);
  });
});

describe("limpeza dos dados", () => {
  it("corta o histórico em desdobramento não ajustado e em preço parado", () => {
    expect(limparPrecos([["2025-01", 400], ["2025-02", 390], ["2025-03", 50], ["2025-04", 52]])).toEqual([["2025-03", 50], ["2025-04", 52]]);
    expect(limparPrecos([["2024-01", 63], ["2024-02", 63], ["2024-03", 63], ["2024-04", 63], ["2024-05", 98], ["2024-06", 99]])).toEqual([["2024-05", 98], ["2024-06", 99]]);
  });
  it("quantidade de ações informada em milhares", () => {
    const f = boa.balanco!;
    expect(conferirAcoes({ ...f, acoes: 1e6 }, 12, 1).acoes).toBe(1e9); // P/VP 0,0012 -> 1,2
    expect(conferirAcoes({ ...f, acoes: 5e7 }, 12, 1).acoes).toBe(null); // P/VP 0,06: quantidade não confiável
  });
});
