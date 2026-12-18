import { describe, expect, it } from "vitest";
import { metaDeRenda, projetar, simularCompra } from "./simulacao";

describe("simularCompra", () => {
  it("compra só cotas inteiras e mostra a sobra", () => {
    const c = simularCompra(1000, 9.5, 0.1);
    expect(c.cotas).toBe(105);
    expect(c.gasto).toBeCloseTo(997.5);
    expect(c.sobra).toBeCloseTo(2.5);
    expect(c.rendaMensal).toBeCloseTo(10.5);
  });
  it("valor menor que uma cota não compra nada", () => {
    expect(simularCompra(50, 100, 1).cotas).toBe(0);
  });
});

describe("metaDeRenda", () => {
  it("calcula cotas e investimento para a renda desejada, descontando o que você já tem", () => {
    const m = metaDeRenda(100, 10, 0.1, 300)!;
    expect(m.cotas).toBe(1000);
    expect(m.faltam).toBe(700);
    expect(m.investimento).toBe(7000);
  });
  it("sem provento não há meta possível", () => {
    expect(metaDeRenda(100, 10, 0)).toBeNull();
  });
});

describe("projetar", () => {
  const base = { preco: 10, proventoMensal: 0.1, valorInicial: 1000, aporteMensal: 100, anos: 10 };

  it("começa com as cotas do valor inicial e soma os aportes", () => {
    const p = projetar({ ...base, reinvestir: false });
    expect(p[0]).toMatchObject({ ano: 0, cotas: 100, investidoDoBolso: 1000 });
    expect(p[1].cotas).toBe(100 + 12 * 10);
    expect(p[10].investidoDoBolso).toBe(1000 + 120 * 100);
  });

  it("reinvestir os proventos faz a renda crescer mais", () => {
    const sem = projetar({ ...base, reinvestir: false }).at(-1)!;
    const com = projetar({ ...base, reinvestir: true }).at(-1)!;
    expect(com.rendaMensal).toBeGreaterThan(sem.rendaMensal);
    expect(com.investidoDoBolso).toBe(sem.investidoDoBolso);
  });

  it("sem aporte e sem reinvestir, a renda fica parada", () => {
    const p = projetar({ ...base, aporteMensal: 0, reinvestir: false });
    expect(p.at(-1)!.rendaMensal).toBeCloseTo(10);
    expect(p.at(-1)!.proventosRecebidos).toBeCloseTo(10 * 120);
  });
});
