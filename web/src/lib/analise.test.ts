import { describe, expect, it } from "vitest";
import { alertasFundo, calcularScore, metricasProventos, numeroMagico, sugerirAporte } from "./analise";

const HOJE = new Date("2026-12-15T12:00:00Z");
const serie = (valores: number[]) =>
  valores.map((valor, i) => {
    const d = new Date(Date.UTC(2026, 11 - (valores.length - 1 - i), 10));
    return { data: d.toISOString().slice(0, 10), valor };
  });

describe("metricasProventos", () => {
  it("fundo regular", () => {
    const m = metricasProventos(serie(Array(12).fill(0.1)), 10, HOJE);
    expect(m.mesesPagos).toBe(12);
    expect(m.dy12m).toBeCloseTo(12);
    expect(m.mediaMensal).toBeCloseTo(0.1);
    expect(m.cv).toBe(0);
  });
  it("sem proventos", () => {
    expect(metricasProventos([], 10, HOJE).dy12m).toBe(0);
  });
  it("detecta queda", () => {
    const m = metricasProventos(serie([...Array(6).fill(0.12), ...Array(6).fill(0.08)]), 10, HOJE);
    expect(m.tendenciaPct).toBeLessThan(-30);
  });
  it("mês com provento zero não conta como pago", () => {
    const m = metricasProventos(serie([...Array(11).fill(0.1), 0]), 10, HOJE);
    expect(m.mesesPagos).toBe(11);
  });
  it("limita distribuição extraordinária no DY, mas registra o total pago", () => {
    const m = metricasProventos(serie([8.5, ...Array(11).fill(0.85)]), 100, HOJE);
    expect(m.extraordinario).toBe(true);
    expect(m.total12m).toBeCloseTo(8.5 + 0.85 * 11);
    expect(m.dy12m).toBeCloseTo(((0.85 * 2.5 + 0.85 * 11) / 100) * 100);
  });
  it("ignora proventos com mais de 12 meses", () => {
    const m = metricasProventos(serie(Array(24).fill(0.1)), 10, HOJE);
    expect(m.mesesPagos).toBe(12);
  });
});

describe("calcularScore", () => {
  it("penaliza P/VP muito baixo e irregularidade", () => {
    const bom = calcularScore(12, 0.9, 12, 0, 0.05);
    expect(bom).toBeGreaterThan(calcularScore(12, 0.6, 12, 0, 0.05));
    expect(bom).toBeGreaterThan(calcularScore(12, 0.9, 7, -25, 0.6));
  });
  it("fica entre 0 e 100", () => {
    expect(calcularScore(30, 0.8, 12, 10, 0)).toBeLessThanOrEqual(100);
    expect(calcularScore(0, 2, 0, -100, 5)).toBeGreaterThanOrEqual(0);
  });
});

it("alertas", () => {
  expect(alertasFundo(0.6, 8, -20, 18)).toHaveLength(4);
  expect(alertasFundo(0.95, 12, 0, 11)).toHaveLength(0);
});

it("numeroMagico", () => {
  expect(numeroMagico(10, 0.1)).toBe(100);
  expect(numeroMagico(10, 0)).toBe(0);
});

describe("sugerirAporte", () => {
  const cands = [
    { ticker: "AAAA11", setor: "Logística", preco: 100, score: 80, mediaMensal: 0.9 },
    { ticker: "BBBB11", setor: "Papel (CRI)", preco: 10, score: 75, mediaMensal: 0.1 },
  ];
  it("respeita o valor, usa cotas inteiras e prioriza setor sem peso", () => {
    const plano = sugerirAporte(500, cands, { "Logística": 100 }, 60);
    expect(plano.reduce((s, l) => s + l.valor, 0)).toBeLessThanOrEqual(500);
    expect(plano.every((l) => Number.isInteger(l.cotas))).toBe(true);
    expect(plano[0].ticker).toBe("BBBB11");
  });
  it("respeita o máximo de fundos", () => {
    const muitos = Array.from({ length: 8 }, (_, i) => ({ ticker: `F${"ABCDEFGH"[i]}AA11`, setor: "Logística", preco: 10, score: 80 - i, mediaMensal: 0.1 }));
    expect(sugerirAporte(1000, muitos, {}, 100, 3)).toHaveLength(3);
  });
  it("no máximo 2 fundos do mesmo setor", () => {
    const c = [
      ...["AAAA11", "BBBB11", "CCCC11"].map((t, i) => ({ ticker: t, setor: "Shoppings", preco: 10, score: 90 - i, mediaMensal: 0.1 })),
      { ticker: "DDDD11", setor: "Logística", preco: 10, score: 60, mediaMensal: 0.1 },
    ];
    const plano = sugerirAporte(100, c, {}, 100, 3);
    expect(plano.map((l) => l.ticker).sort()).toEqual(["AAAA11", "BBBB11", "DDDD11"]);
  });
  it("nada a fazer sem valor", () => {
    expect(sugerirAporte(0, cands, {})).toEqual([]);
  });
});
