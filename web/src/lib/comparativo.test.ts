import { describe, expect, it } from "vitest";
import { compararCarteira } from "./comparativo";
import { interpretarCdi } from "./indices";
import type { FundoMercado } from "./mercado";
import { interpretarFechamentos } from "./yahoo";

const fundo = (ticker: string, historicoPreco: [string, number][], proventos: [string, number][]) =>
  ({ ticker, historicoPreco, proventos }) as unknown as FundoMercado;

describe("comparação com IFIX e CDI", () => {
  const indices = {
    ifix: [
      ["2026-09", 3000],
      ["2026-10", 3030],
      ["2026-11", 3060],
      ["2026-12", 2970],
    ] as [string, number][],
    cdi: [
      ["2026-10", 1],
      ["2026-11", 1],
    ] as [string, number][],
  };
  const porTicker = new Map([
    [
      "AAAA11",
      fundo(
        "AAAA11",
        [
          ["2026-09", 10],
          ["2026-10", 10.5],
          ["2026-12", 11],
        ],
        [
          ["2026-10-01", 0.1],
          ["2026-11-03", 0.1],
        ],
      ),
    ],
    ["NOVO11", fundo("NOVO11", [["2026-12", 100]], [])],
  ]);

  it("valorização + proventos, base 100, com fundo novo fora e CDI do último mês estimado", () => {
    const r = compararCarteira(
      [
        { ticker: "AAAA11", cotas: 100 },
        { ticker: "NOVO11", cotas: 1 },
      ],
      porTicker,
      indices,
      3,
    )!;
    expect(r.fora).toEqual(["NOVO11"]);
    expect(r.pontos.map((p) => p.mes)).toEqual(["2026-09", "2026-10", "2026-11", "2026-12"]);
    // Novembro sem negócio: repete o preço de outubro (10,50)
    expect(r.pontos.map((p) => Math.round(p.carteira * 100) / 100)).toEqual([100, 106, 107, 112]);
    expect(r.pontos[3].ifix).toBeCloseTo(99);
    expect(r.pontos[3].cdi).toBeCloseTo(100 * 1.01 ** 3);
    expect(r.cdiEstimadoDesde).toBe("2026-12");
  });

  it("sem histórico suficiente, sem comparação", () => {
    expect(compararCarteira([{ ticker: "AAAA11", cotas: 1 }], porTicker, indices, 12)).toBeNull();
    expect(compararCarteira([{ ticker: "NOVO11", cotas: 1 }], porTicker, indices, 3)).toBeNull();
  });
});

describe("leitura das fontes", () => {
  it("CDI do Banco Central", () => {
    expect(
      interpretarCdi([
        { data: "01/02/2026", valor: "0.99" },
        { data: "01/01/2026", valor: "1.16" },
        { data: "x", valor: "1" },
      ]),
    ).toEqual([
      ["2026-01", 1.16],
      ["2026-02", 0.99],
    ]);
    expect(interpretarCdi({ erro: 1 })).toEqual([]);
  });

  it("fechamentos mensais do Yahoo", () => {
    const json = {
      chart: {
        result: [
          {
            timestamp: [1793502000, 1796180400, 1798554451], // 01/11/2026, 01/12/2026 e um instante de dezembro
            indicators: { quote: [{ close: [10.123, null, 10.5] }] },
          },
        ],
      },
    };
    expect(interpretarFechamentos(json)).toEqual([
      ["2026-11", 10.12],
      ["2026-12", 10.5],
    ]);
  });
});
