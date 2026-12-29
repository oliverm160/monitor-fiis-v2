import { describe, expect, it } from "vitest";
import { alertasCarteira, avaliarRegras, descreverRegra, exportarConfig, lerConfig, mensagemTelegram, novos, type DadosAlerta, type Regra } from "./alertas";

const mensais = (valores: number[], ultimoMes = 12): [string, number][] =>
  valores.map((v, i) => [`2026-${String(ultimoMes - valores.length + 1 + i).padStart(2, "0")}-01`, v]);

const dados = new Map<string, DadosAlerta>([
  ["HGLG11", { ticker: "HGLG11", preco: 150, pvp: 0.88, dy12m: 9.5, proventos: mensais([1.1, 1.1, 1.1, 1.1, 1.1, 1.1]), oficial: true }],
  ["MXRF11", { ticker: "MXRF11", preco: 9.4, pvp: 0.97, dy12m: 12.8, proventos: mensais([0.1, 0.1, 0.1, 0.1, 0.1, 0.08]), oficial: true }],
  ["KNRI11", { ticker: "KNRI11", preco: 140, pvp: 0.9, dy12m: 8, proventos: mensais([1, 1, 1, 1, 1, 1], 10), oficial: true }],
]);

describe("regras", () => {
  const regras: Regra[] = [
    { id: "a", ticker: "HGLG11", tipo: "pvpAbaixo", valor: 0.9 },
    { id: "b", ticker: "HGLG11", tipo: "precoAbaixo", valor: 140 },
    { id: "c", ticker: "MXRF11", tipo: "precoAbaixo", valor: 9.5 },
    { id: "d", ticker: "MXRF11", tipo: "dyAcima", valor: 12 },
    { id: "e", ticker: "XXXX11", tipo: "precoAcima", valor: 1 },
  ];
  it("dispara só as que valem agora", () => {
    const r = avaliarRegras(regras, dados);
    expect(r.map((a) => a.regraId)).toEqual(["a", "c", "d"]);
    expect(r[0].texto).toBe("HGLG11: P/VP abaixo de 0,90 → agora P/VP 0,88.");
    expect(descreverRegra(regras[2])).toBe("MXRF11: Cotação abaixo de R$ 9,50");
  });
});

describe("avisos da carteira", () => {
  it("corte de provento e fundo que parou de anunciar", () => {
    const r = alertasCarteira(["HGLG11", "MXRF11", "KNRI11"], dados, "2026-12-29");
    expect(r.map((a) => a.chave)).toEqual(["corte:MXRF11:2026-12-01", "parou:KNRI11:2026-10-01"]);
    expect(r[0].texto).toContain("20% abaixo do normal");
  });
});

describe("robô", () => {
  it("manda só o que é novo", () => {
    const a = avaliarRegras([{ id: "a", ticker: "HGLG11", tipo: "pvpAbaixo", valor: 0.9 }], dados);
    expect(novos(a, ["regra:a"])).toEqual([]);
    expect(novos(a, [])).toHaveLength(1);
    expect(mensagemTelegram(a, "https://x")).toContain("1 alerta novo");
  });

  it("configuração ida e volta, sem quantidades", () => {
    const texto = exportarConfig({ regras: [{ id: "z", ticker: "HGLG11", tipo: "pvpAbaixo", valor: 0.9 }], carteira: ["MXRF11"] });
    expect(texto).toBe('{"r":[["HGLG11","pvpAbaixo",0.9]],"c":["MXRF11"]}');
    expect(lerConfig(texto)).toEqual({ regras: [{ id: "r0", ticker: "HGLG11", tipo: "pvpAbaixo", valor: 0.9 }], carteira: ["MXRF11"] });
    expect(lerConfig("lixo")).toBeNull();
    expect(lerConfig("")).toBeNull();
  });
});
