import { describe, expect, it } from "vitest";
import { dataBR, dataCom, diaDePregao, feriadosB3, pascoa, pregoesAtrasados } from "./datas";

describe("calendário da B3", () => {
  it("calcula a Páscoa", () => {
    expect(pascoa(2025).toISOString().slice(0, 10)).toBe("2025-04-20");
    expect(pascoa(2026).toISOString().slice(0, 10)).toBe("2026-04-05");
    expect(pascoa(2027).toISOString().slice(0, 10)).toBe("2027-03-28");
  });

  it("inclui feriados fixos e móveis de 2026", () => {
    const f = feriadosB3(2026);
    for (const d of ["2026-02-16", "2026-02-17", "2026-04-03", "2026-06-04", "2026-11-02", "2026-11-20", "2026-12-24"]) expect(f.has(d)).toBe(true);
    expect(f.has("2026-11-03")).toBe(false);
  });

  it("dia de pregão: não é fim de semana nem feriado", () => {
    expect(diaDePregao("2026-12-18")).toBe(true); // sexta
    expect(diaDePregao("2026-12-19")).toBe(false); // sábado
    expect(diaDePregao("2026-11-02")).toBe(false); // Finados
  });

  it("data-com é o último pregão antes da data ex", () => {
    expect(dataCom("2026-12-01")).toBe("2026-11-30"); // terça -> segunda
    expect(dataCom("2026-11-03")).toBe("2026-10-30"); // pula Finados (segunda) e o fim de semana
    expect(dataCom("2026-02-18")).toBe("2026-02-13"); // pula o Carnaval
    expect(dataCom("2027-01-04")).toBe("2026-12-30"); // pula 31/12 e 1/1
  });

  it("formata a data", () => {
    expect(dataBR("2026-11-03")).toBe("03/11/2026");
  });
});

describe("dados atrasados", () => {
  const gerado = "2026-12-28T21:40:00Z"; // segunda, 18h40 em Brasília
  it("em dia até a atualização do pregão seguinte ter tempo de rodar", () => {
    expect(pregoesAtrasados(gerado, new Date("2026-12-29T23:00:00Z"))).toBe(0); // terça 20h: ainda dentro da folga
    expect(pregoesAtrasados(gerado, new Date("2026-12-30T02:00:00Z"))).toBe(1); // terça 23h: faltou a de terça
  });
  it("conta só dias de pregão (31/12 e 01/01 não têm)", () => {
    expect(pregoesAtrasados(gerado, new Date("2027-01-02T12:00:00Z"))).toBe(2); // terça e quarta
    expect(pregoesAtrasados(gerado, new Date("2027-01-05T12:00:00Z"))).toBe(3); // + segunda, 04/01
  });
});
