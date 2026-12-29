import { describe, expect, it } from "vitest";
import {
  apurar,
  consolidar,
  cotasEm,
  csvOperacoes,
  discriminacao,
  lerCsvOperacoes,
  numeroBR,
  proventosRecebidos,
  vencimentoDarf,
  type Operacao,
} from "./operacoes";

let n = 0;
const op = (ticker: string, tipo: "compra" | "venda", data: string, cotas: number, preco: number, taxas = 0): Operacao => ({
  id: `id${String(n++).padStart(4, "0")}`,
  ticker,
  tipo,
  data,
  cotas,
  preco,
  taxas,
});

describe("preço médio", () => {
  it("média ponderada com taxas; venda não muda o preço médio", () => {
    const ops = [op("MXRF11", "compra", "2026-01-10", 100, 10, 1), op("MXRF11", "compra", "2026-02-10", 100, 9), op("MXRF11", "venda", "2026-03-10", 50, 11)];
    const { posicoes, vendas, erros } = consolidar(ops);
    expect(erros).toEqual([]);
    expect(posicoes[0].cotas).toBe(150);
    expect(posicoes[0].precoMedio).toBeCloseTo(1901 / 200, 6);
    expect(vendas[0].lucro).toBeCloseTo(50 * 11 - 50 * (1901 / 200), 6);
  });

  it("ordem pela data, não pela ordem de cadastro, e saldo inicial vem antes", () => {
    const ops = [op("HGLG11", "venda", "2026-05-01", 10, 160), op("HGLG11", "compra", "2026-04-01", 10, 150), op("HGLG11", "compra", "", 5, 140)];
    const r = consolidar(ops);
    expect(r.erros).toEqual([]);
    expect(r.posicoes[0].cotas).toBe(5);
    // PM antes da venda: (5x140 + 10x150)/15
    expect(r.vendas[0].custo).toBeCloseTo(10 * (2200 / 15), 6);
  });

  it("avisa venda maior que a posição e zera ao vender tudo", () => {
    const r = consolidar([op("KNRI11", "compra", "2026-01-01", 10, 100), op("KNRI11", "venda", "2026-02-01", 12, 110)]);
    expect(r.erros.length).toBe(1);
    expect(r.posicoes).toEqual([]);
  });

  it("cotas em uma data", () => {
    const ops = [op("XPML11", "compra", "2026-01-05", 10, 100), op("XPML11", "compra", "2026-03-05", 5, 100)];
    expect(cotasEm(ops, "XPML11", "2026-01-04")).toBe(0);
    expect(cotasEm(ops, "XPML11", "2026-01-05")).toBe(10);
    expect(cotasEm(ops, "XPML11", "2026-12-31")).toBe(15);
  });
});

describe("imposto", () => {
  it("20% do lucro, menos o IRRF, com prejuízo abatido nos meses seguintes", () => {
    const ops = [
      op("BTLG11", "compra", "2026-01-02", 100, 100),
      op("BTLG11", "venda", "2026-02-02", 50, 90), // prejuízo de 500
      op("BTLG11", "venda", "2026-03-02", 50, 130), // lucro de 1500
    ];
    const [fev, mar] = apurar(consolidar(ops).vendas);
    expect(fev.lucro).toBeCloseTo(-500);
    expect(fev.pagar).toBe(0);
    expect(fev.prejuizoAcumulado).toBeCloseTo(500);
    expect(mar.prejuizoUsado).toBeCloseTo(500);
    expect(mar.base).toBeCloseTo(1000);
    // IRRF de fevereiro (4500 x 0,005% = 0,225) sobra e é usado em março com o de março (6500 x 0,005% = 0,325)
    expect(mar.pagar).toBeCloseTo(200 - 0.55, 2);
    expect(mar.vencimento).toBe("2026-04-30");
  });

  it("DARF abaixo de R$ 10 passa para o mês seguinte", () => {
    const ops = [
      op("MXRF11", "compra", "2026-01-02", 100, 10),
      op("MXRF11", "venda", "2026-02-02", 10, 14), // lucro 40 -> imposto 8
      op("MXRF11", "venda", "2026-03-02", 10, 14), // lucro 40 -> imposto 8 + 8 pendente
    ];
    const [fev, mar] = apurar(consolidar(ops).vendas);
    expect(fev.pagar).toBe(0);
    expect(fev.devido).toBeCloseTo(8, 1);
    expect(mar.pagar).toBeCloseTo(16, 1);
  });

  it("vencimento no último dia útil do mês seguinte", () => {
    expect(vencimentoDarf("2026-01")).toBe("2026-02-27"); // 28/02/2026 é sábado
    expect(vencimentoDarf("2026-11")).toBe("2026-12-30"); // 31/12 não tem pregão
    expect(vencimentoDarf("2026-12")).toBe("2027-01-29");
  });
});

describe("proventos recebidos", () => {
  it("conta as cotas da data-com (oficial) e do fim do mês anterior (CVM)", () => {
    const ops = [op("MXRF11", "compra", "2026-03-10", 100, 10), op("MXRF11", "compra", "2026-05-15", 100, 10)];
    const oficiais: [string, number][] = [
      ["2026-03-01", 0.1], // antes da compra
      ["2026-04-01", 0.1], // 100 cotas
      ["2026-05-15", 0.1], // data ex no dia da compra: não tem direito -> 100
      ["2026-06-01", 0.1], // 200
      ["2025-12-01", 0.1], // outro ano
    ];
    expect(proventosRecebidos(ops, "MXRF11", oficiais, "oficial", 2026)).toBeCloseTo(40);
    expect(proventosRecebidos(ops, "MXRF11", [["2026-04-01", 0.1], ["2026-06-01", 0.1]], "cvm", 2026)).toBeCloseTo(30);
  });
});

describe("planilhas", () => {
  const id = (() => {
    let i = 0;
    return () => `c${i++}`;
  })();

  it("lê o extrato de negociação da B3", () => {
    const csv = [
      "Data do Negócio;Tipo de Movimentação;Mercado;Prazo/Vencimento;Instituição;Código de Negociação;Quantidade;Preço;Valor",
      "15/01/2026;Compra;Mercado à Vista;-;XP INVESTIMENTOS;MXRF11;100;R$ 9,85;R$ 985,00",
      "20/02/2026;Venda;Mercado Fracionário;-;XP INVESTIMENTOS;HGLG11F;3;1.155,10;3.465,30",
      "linha;quebrada",
    ].join("\n");
    const r = lerCsvOperacoes(csv, id);
    expect(r.ignoradas).toBe(1);
    expect(r.operacoes.map(({ ticker, tipo, data, cotas, preco }) => [ticker, tipo, data, cotas, preco])).toEqual([
      ["MXRF11", "compra", "2026-01-15", 100, 9.85],
      ["HGLG11", "venda", "2026-02-20", 3, 1155.1],
    ]);
  });

  it("ida e volta pela planilha do site", () => {
    const ops = [op("KNCR11", "compra", "2026-01-15", 10, 100.5, 1.2), op("KNCR11", "venda", "2026-02-15", 4, 101)];
    const r = lerCsvOperacoes(csvOperacoes(ops), id);
    expect(r.operacoes.map(({ id, ...o }) => (void id, o))).toEqual(ops.map(({ id, ...o }) => (void id, o)));
  });

  it("números em formato brasileiro", () => {
    expect(numeroBR("1.234,56")).toBe(1234.56);
    expect(numeroBR("R$ 9,85")).toBe(9.85);
    expect(numeroBR("9.85")).toBe(9.85);
  });

  it("texto da declaração", () => {
    expect(discriminacao({ ticker: "MXRF11", cotas: 100, custo: 985 }, "MAXI RENDA", "97.521.225/0001-25").replace(/\u00a0/g, " ")).toBe(
      "100 cotas do fundo MXRF11 (MAXI RENDA), CNPJ 97.521.225/0001-25, custo total de R$ 985,00 (preço médio de R$ 9,85).",
    );
  });
});
