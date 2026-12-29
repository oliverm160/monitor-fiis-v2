import { describe, expect, it } from "vitest";
import { agendaFundo, dataPeloPadrao, descreverPadrao, gerarIcs, padraoDataCom, pregoesDoMes, proximoPregao } from "./calendario";

describe("dias de pregão", () => {
  it("dezembro de 2026 sem 24, 25 e 31", () => {
    const dez = pregoesDoMes(2026, 12);
    expect(dez.at(-1)).toBe("2026-12-30");
    expect(dez).not.toContain("2026-12-25");
    expect(proximoPregao("2026-12-30")).toBe("2027-01-04");
  });
});

describe("hábito da data-com", () => {
  it("último dia útil do mês", () => {
    const p = padraoDataCom(["2026-09-30", "2026-10-30", "2026-11-30"]);
    expect(p).toEqual({ tipo: "fim", n: 1 });
    expect(dataPeloPadrao(p!, 2026, 12)).toBe("2026-12-30");
    expect(descreverPadrao(p!)).toBe("último dia útil do mês");
  });

  it("n-ésimo dia útil do começo do mês", () => {
    // 8º pregão de set, out e nov de 2026
    const datas = [9, 10, 11].map((m) => pregoesDoMes(2026, m)[7]);
    expect(padraoDataCom(datas)).toEqual({ tipo: "inicio", n: 8 });
  });

  it("dia fixo do calendário, voltando para o pregão anterior", () => {
    // 15/11/2026 é domingo: data-com na sexta, 13
    const p = padraoDataCom(["2026-09-15", "2026-10-15", "2026-11-13"]);
    expect(p).toEqual({ tipo: "dia", n: 15 });
    expect(dataPeloPadrao(p!, 2027, 8)).toBe("2027-08-13"); // 15/08/2027 é domingo
  });

  it("sem hábito claro, sem previsão", () => {
    expect(padraoDataCom(["2026-09-03", "2026-10-21", "2026-11-12"])).toBeNull();
    expect(padraoDataCom(["2026-10-30", "2026-11-30"])).toBeNull();
  });
});

describe("agenda", () => {
  // Data ex = pregão seguinte à data-com (último dia útil)
  const proventos: [string, number][] = [
    ["2026-10-01", 0.1],
    ["2026-11-03", 0.1],
    ["2026-12-01", 0.12],
  ];

  it("mostra o anunciado e prevê os próximos meses", () => {
    const ag = agendaFundo("MXRF11", 100, proventos, "2026-11-20", "2027-02-28");
    expect(ag.map((e) => [e.dataCom, e.previsto, e.valorPorCota])).toEqual([
      ["2026-11-30", false, 0.12],
      ["2026-12-30", true, 0.1],
      ["2027-01-29", true, 0.1],
      ["2027-02-26", true, 0.1],
    ]);
    expect(ag[1].dataEx).toBe("2027-01-04");
    expect(ag[0].total).toBeCloseTo(12);
  });

  it("gera o calendário (.ics)", () => {
    const ics = gerarIcs(agendaFundo("MXRF11", 100, proventos, "2026-12-01", "2026-12-31"), new Date("2026-12-18T12:00:00Z"));
    expect(ics).toContain("DTSTART;VALUE=DATE:20261230");
    expect(ics).toContain("SUMMARY:Data-com MXRF11 (previsão)");
    expect(ics.split("\r\n").at(-1)).toBe("END:VCALENDAR");
  });
});
