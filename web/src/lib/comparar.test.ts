import { describe, expect, it } from "vitest";
import { comparar, lerTickers, melhoresNoCriterio, type ItemComparado } from "./comparar";

const item = (ticker: string, extra: Partial<ItemComparado> = {}): ItemComparado => ({
  ticker,
  dy12m: 10,
  pvp: 1,
  mesesPagos: 12,
  tendencia: 0,
  cv: 10,
  vpVar12m: 0,
  patrimonio: 1e9,
  cotistas: 100_000,
  volume: 1e6,
  taxaAdm: 1,
  nota: 60,
  ...extra,
});

describe("melhoresNoCriterio", () => {
  it("maior DY vence; menor P/VP vence", () => {
    const itens = [item("AAAA11", { dy12m: 12, pvp: 0.9 }), item("BBBB11", { dy12m: 9, pvp: 0.8 })];
    expect(melhoresNoCriterio(itens, "dy12m", "maior")).toEqual(["AAAA11"]);
    expect(melhoresNoCriterio(itens, "pvp", "menor")).toEqual(["BBBB11"]);
  });

  it("ignora quem não tem o dado e não premia quando todos empatam", () => {
    const itens = [item("AAAA11", { taxaAdm: null, pvp: 0 }), item("BBBB11", { taxaAdm: 0.8, pvp: 0.9 })];
    expect(melhoresNoCriterio(itens, "taxaAdm", "menor")).toEqual([]); // só um tem o dado
    expect(melhoresNoCriterio(itens, "pvp", "menor")).toEqual([]); // P/VP 0 = sem dado
    expect(melhoresNoCriterio([item("AAAA11"), item("BBBB11")], "dy12m", "maior")).toEqual([]);
  });

  it("empate entre os melhores conta para os dois", () => {
    const itens = [item("AAAA11", { dy12m: 12 }), item("BBBB11", { dy12m: 12 }), item("CCCC11", { dy12m: 8 })];
    expect(melhoresNoCriterio(itens, "dy12m", "maior")).toEqual(["AAAA11", "BBBB11"]);
  });
});

describe("comparar", () => {
  it("conta vitórias e aponta o destaque", () => {
    const r = comparar([item("AAAA11", { dy12m: 12, nota: 80, taxaAdm: 0.5 }), item("BBBB11", { pvp: 0.8 })]);
    expect(r.placar[0]).toEqual({ ticker: "AAAA11", vitorias: 3 });
    expect(r.placar[1]).toEqual({ ticker: "BBBB11", vitorias: 1 });
    expect(r.destaque).toBe("AAAA11");
  });

  it("sem destaque quando empatam no placar", () => {
    const r = comparar([item("AAAA11", { dy12m: 12 }), item("BBBB11", { pvp: 0.8 })]);
    expect(r.destaque).toBeNull();
  });
});

describe("lerTickers", () => {
  it("aceita vírgula ou espaço, ignora inválidos e repetidos, limita a 4", () => {
    expect(lerTickers("mxrf11,HGLG11 xx, MXRF11;KNRI11,XPML11,VISC11")).toEqual(["MXRF11", "HGLG11", "KNRI11", "XPML11"]);
    expect(lerTickers(null)).toEqual([]);
  });
});
