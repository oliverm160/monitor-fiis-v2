import { describe, expect, it } from "vitest";
import { buscarProventos, cotasParaMeta, mesesAteMeta, planoParaMeta, rendaDoValor, rendePorMil, type LinhaBusca } from "./calculadora";

const mxrf = { ticker: "MXRF11", preco: 9.5, mediaMensal: 0.1 };
const hglg = { ticker: "HGLG11", preco: 150, mediaMensal: 1.1 };

describe("calculadora de proventos", () => {
  it("quanto recebo com um valor", () => {
    expect(rendaDoValor(1000, mxrf)).toEqual({ cotas: 105, custo: 997.5, sobra: 2.5, mensal: 10.5, anual: 126 });
    expect(rendaDoValor(100, hglg).cotas).toBe(0);
  });

  it("quanto preciso para a meta", () => {
    expect(cotasParaMeta(100, mxrf)).toEqual({ cotas: 1000, custo: 9500 });
    const p = planoParaMeta(200, [mxrf, hglg, { ticker: "SEM11", preco: 10, mediaMensal: 0 }]);
    expect(p.compras.map((c) => [c.ticker, c.cotas])).toEqual([
      ["MXRF11", 1000],
      ["HGLG11", 91],
    ]);
    expect(p.total).toBe(23150);
    expect(p.renda).toBeCloseTo(200.1, 5);
    expect(planoParaMeta(0, [mxrf]).compras).toEqual([]);
  });

  it("meses até a meta guardando todo mês", () => {
    // R$ 100 por mês a 1% ao mês: para R$ 100 de renda são R$ 10 mil
    expect(mesesAteMeta(100, 100, 0.01)).toBe(70);
    expect(mesesAteMeta(100, 0, 0.01)).toBeNull();
  });

  it("busca por provento: filtra e ordena pelo que R$ 1.000 rendem", () => {
    const linhas: LinhaBusca[] = [
      { ...mxrf, setor: "Papel (CRI)", dy12m: 12.6, mesesPagos: 12 },
      { ...hglg, setor: "Logística", dy12m: 8.8, mesesPagos: 12 },
      { ticker: "IRRG11", preco: 8, mediaMensal: 0.09, setor: "Papel (CRI)", dy12m: 13.5, mesesPagos: 10 },
    ];
    expect(rendePorMil(mxrf)).toBeCloseTo(10.5);
    const base = { dyMin: 0, precoMax: null, setor: "", somenteTodoMes: false, ordem: "rende" as const };
    expect(buscarProventos(linhas, base).map((l) => l.ticker)).toEqual(["IRRG11", "MXRF11", "HGLG11"]);
    expect(buscarProventos(linhas, { ...base, somenteTodoMes: true, precoMax: 20 }).map((l) => l.ticker)).toEqual(["MXRF11"]);
    expect(buscarProventos(linhas, { ...base, dyMin: 10, ordem: "preco" }).map((l) => l.ticker)).toEqual(["IRRG11", "MXRF11"]);
  });
});
