import { describe, expect, it } from "vitest";
import { avaliarMomento } from "./momento";

const comprar = { acao: "Comprar" as const, motivos: [] };

describe("avaliarMomento", () => {
  it("calcula o preço-teto pelo DY mínimo", () => {
    // R$ 1,00 por mês = R$ 12 por ano; para 10% ao ano, pagar até R$ 120
    const m = avaliarMomento({ preco: 100, vp: 110, mediaMensal: 1 }, comprar, 10);
    expect(m.precoTeto).toBeCloseTo(120);
    expect(m.faixaCompra![0]).toBeCloseTo(93.5);
    expect(m.faixaCompra![1]).toBe(110);
    expect(m.veredito).toBe("Bom momento");
  });

  it("acima do teto: aguarde, e diz até quanto precisa cair", () => {
    const m = avaliarMomento({ preco: 150, vp: 160, mediaMensal: 1 }, comprar, 10);
    expect(m.veredito).toBe("Aguarde");
    expect(m.resumo).toMatch(/R\$\s120,00/); // o formatador usa espaço não separável
    expect(m.distanciaTetoPct).toBeCloseTo(25);
  });

  it("fundo com problema grave: evite, mesmo barato", () => {
    const m = avaliarMomento(
      { preco: 50, vp: 110, mediaMensal: 1 },
      { acao: "Evitar", motivos: [{ tipo: "grave", texto: "Pagou proventos em só 6 dos últimos 12 meses" }] },
      10,
    );
    expect(m.veredito).toBe("Evite");
    expect(m.resumo).toContain("pagou proventos em só 6");
  });

  it("cabe no teto mas está acima do VP: preço justo, sem margem", () => {
    const m = avaliarMomento({ preco: 100, vp: 90, mediaMensal: 1 }, comprar, 10);
    expect(m.veredito).toBe("Preço justo");
    expect(m.resumo).toContain("acima do valor patrimonial");
  });

  it("cabe no teto mas com pontos de atenção: preço justo", () => {
    expect(avaliarMomento({ preco: 100, vp: 110, mediaMensal: 1 }, { acao: "Observar", motivos: [] }, 10).veredito).toBe("Preço justo");
  });

  it("sem proventos não há teto", () => {
    const m = avaliarMomento({ preco: 100, vp: 110, mediaMensal: 0 }, comprar, 10);
    expect(m.precoTeto).toBeNull();
    expect(m.veredito).toBe("Aguarde");
  });
});
