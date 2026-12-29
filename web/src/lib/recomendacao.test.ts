import { describe, expect, it } from "vitest";
import { melhoresParaAporte, motivosDoFundo, recomendar, type ContextoCarteira, type DadosFundo } from "./recomendacao";

const bom: DadosFundo = {
  ticker: "BOMM11",
  setor: "Logística",
  score: 75,
  pvp: 0.9,
  dy12m: 11,
  mesesPagos: 12,
  tendencia: 0,
  cv: 0.05,
  extraordinario: false,
  patrimonio: 5e9,
  cotistas: 300_000,
  vpVar12m: 1.5,
  informeAtrasado: false,
};
const fora: ContextoCarteira = { naCarteira: false, pesoFundoPct: 0, pesoSetorPct: 0, carteiraVazia: true };

describe("recomendar", () => {
  it("fundo sólido, com desconto e bom DY: Comprar", () => {
    const r = recomendar(bom, fora);
    expect(r.acao).toBe("Comprar");
    expect(r.motivos.every((m) => m.tipo === "positivo")).toBe(true);
  });

  it("um problema grave sempre leva a Evitar, mesmo com score alto", () => {
    expect(recomendar({ ...bom, patrimonio: 150e6 }, fora).acao).toBe("Evitar");
    expect(recomendar({ ...bom, vpVar12m: -12 }, fora).acao).toBe("Evitar");
    expect(recomendar({ ...bom, mesesPagos: 7 }, fora).acao).toBe("Evitar");
    expect(recomendar({ ...bom, pvp: 0.6 }, fora).acao).toBe("Evitar");
    expect(recomendar({ ...bom, pvp: 0 }, fora).acao).toBe("Evitar");
  });

  it("na carteira, problema grave vira Revisar", () => {
    const r = recomendar({ ...bom, tendencia: -30 }, { naCarteira: true, pesoFundoPct: 10, pesoSetorPct: 10, carteiraVazia: false });
    expect(r.acao).toBe("Revisar");
    expect(r.motivos[0].tipo).toBe("grave");
  });

  it("não manda aumentar um fundo que já pesa demais na carteira", () => {
    const cart = { naCarteira: true, pesoFundoPct: 30, pesoSetorPct: 30, carteiraVazia: false };
    const r = recomendar(bom, cart);
    expect(r.acao).toBe("Manter");
    expect(r.motivos.some((m) => m.texto.includes("Já é 30%"))).toBe(true);
    expect(recomendar(bom, { ...cart, pesoFundoPct: 10 }).acao).toBe("Aumentar");
  });

  it("não manda comprar mais de um setor que já passou do limite", () => {
    const r = recomendar(bom, { naCarteira: false, pesoFundoPct: 0, pesoSetorPct: 50, carteiraVazia: false });
    expect(r.acao).not.toBe("Comprar");
  });

  it("dá preferência a setores que você ainda não tem", () => {
    const novo = recomendar(bom, { naCarteira: false, pesoFundoPct: 0, pesoSetorPct: 0, carteiraVazia: false });
    const ja = recomendar(bom, { naCarteira: false, pesoFundoPct: 0, pesoSetorPct: 20, carteiraVazia: false });
    expect(novo.nota).toBeGreaterThan(ja.nota);
    expect(novo.motivos.some((m) => m.texto.startsWith("Diversifica"))).toBe(true);
  });

  it("DY abaixo do mínimo escolhido pesa contra", () => {
    const alto = recomendar(bom, fora, { dyMinimo: 10, pesoMaxFundo: 20, pesoMaxSetor: 35 });
    const exigente = recomendar(bom, fora, { dyMinimo: 13, pesoMaxFundo: 20, pesoMaxSetor: 35 });
    expect(exigente.nota).toBeLessThan(alto.nota);
    expect(exigente.motivos.some((m) => m.texto.includes("abaixo do seu mínimo de 13%"))).toBe(true);
  });

  it("caro, com poucos cotistas e proventos caindo: Observar ou Evitar", () => {
    const r = recomendar({ ...bom, score: 55, pvp: 1.2, cotistas: 20_000, tendencia: -15 }, fora);
    expect(["Observar", "Evitar"]).toContain(r.acao);
    expect(r.motivos.filter((m) => m.tipo === "atencao")).toHaveLength(3);
  });
});

describe("regras de compra", () => {
  it("abaixo do seu DY mínimo nunca é Comprar, mesmo com nota alta", () => {
    const r = recomendar({ ...bom, dy12m: 6.3, score: 90 }, fora);
    expect(r.acao).toBe("Observar");
    expect(r.nota).toBeLessThan(65); // não passa à frente de um fundo recomendado
    expect(recomendar({ ...bom, mesesPagos: 7 }, fora).nota).toBeLessThan(40);
  });
  it("com 2 pontos de atenção não é Comprar", () => {
    const r = recomendar({ ...bom, score: 90, tendencia: -17, vpVar12m: -6 }, fora);
    expect(r.acao).toBe("Observar");
  });
  it("9,96% conta como 10% (como aparece na tela)", () => {
    const r = recomendar({ ...bom, dy12m: 9.96 }, fora);
    expect(r.acao).toBe("Comprar");
    expect(r.motivos.some((m) => m.texto.includes("acima do seu mínimo"))).toBe(true);
  });
});

describe("motivosDoFundo", () => {
  it("explica em português o que encontrou", () => {
    const textos = motivosDoFundo({ ...bom, extraordinario: true }).map((m) => m.texto);
    expect(textos).toContain("Pagou proventos nos 12 meses");
    expect(textos).toContain("Negociado com desconto: P/VP de 0,90");
    expect(textos).toContain("Fundo grande e líquido (R$ 5 bi, 300 mil cotistas)");
    expect(textos.some((t) => t.includes("extraordinária"))).toBe(true);
  });
});

describe("melhoresParaAporte", () => {
  it("só Comprar/Aumentar, maior nota primeiro, até 2 por setor", () => {
    const recs = [
      { ticker: "A", setor: "Log", acao: "Comprar" as const, nota: 80, motivos: [] },
      { ticker: "B", setor: "Log", acao: "Comprar" as const, nota: 79, motivos: [] },
      { ticker: "C", setor: "Log", acao: "Comprar" as const, nota: 78, motivos: [] },
      { ticker: "D", setor: "Papel", acao: "Aumentar" as const, nota: 70, motivos: [] },
      { ticker: "E", setor: "Papel", acao: "Observar" as const, nota: 90, motivos: [] },
    ];
    expect(melhoresParaAporte(recs).map((r) => r.ticker)).toEqual(["A", "B", "D"]);
  });
});

describe("imóveis e dívidas", () => {
  it("vacância, inadimplência e dívida entram nos motivos", () => {
    const textos = (extra: Partial<Parameters<typeof motivosDoFundo>[0]>) => motivosDoFundo({ ...bom, ...extra }).map((m) => `${m.tipo}: ${m.texto}`);
    expect(textos({ vacancia: 2 })).toContain("positivo: Imóveis quase todos alugados (vacância de 2,0%)");
    expect(textos({ vacancia: 20 }).some((t) => t.startsWith("atencao: Vacância de 20,0%"))).toBe(true);
    expect(textos({ vacancia: 45, inadimplencia: 12 }).filter((t) => t.startsWith("grave"))).toHaveLength(2);
    expect(textos({ dividaPct: 50 }).some((t) => t.startsWith("atencao: Dívidas e obrigações de 50%"))).toBe(true);
    expect(textos({ dividaPct: 120 }).some((t) => t.startsWith("grave: Dívidas"))).toBe(true);
    expect(textos({ vacancia: null, dividaPct: null }).some((t) => /Vacância|Dívidas/.test(t))).toBe(false);
  });
});
