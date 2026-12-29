import { describe, expect, it } from "vitest";
import { codificarParaLink, decodificarLink, lerBackup, montarBackup, tempoDesde } from "./backup";

const exemplo = montarBackup(
  {
    carteira: [
      { ticker: "MXRF11", cotas: 800, precoMedio: 9.8 },
      { ticker: "HGLG11", cotas: 40, precoMedio: 155.37 },
    ],
    operacoes: [
      { id: "l00000", ticker: "KNCR11", tipo: "compra", data: "", cotas: 10, preco: 100, taxas: 0 },
      { id: "l00001", ticker: "KNCR11", tipo: "venda", data: "2026-03-05", cotas: 4, preco: 104.5, taxas: 1.2 },
    ],
    criterios: { dyMinimo: 9.5, pesoMaxFundo: 20 },
    plano: { meta: 2000, aporte: 800, reinvestir: true },
  },
  new Date("2026-12-18T12:00:00Z"),
);

describe("arquivo de backup", () => {
  it("ida e volta sem perder nada", () => {
    const r = lerBackup(JSON.stringify(exemplo));
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.backup).toEqual(exemplo);
      expect(r.ignoradas).toBe(0);
    }
  });

  it("ignora posições inválidas e recusa arquivos que não são backup", () => {
    const r = lerBackup(JSON.stringify({ carteira: [{ ticker: "MXRF11", cotas: 1, precoMedio: 10 }, { ticker: "xx", cotas: -1 }] }));
    expect(r.ok && r.backup.carteira.length).toBe(1);
    expect(r.ok && r.ignoradas).toBe(1);
    expect(lerBackup("Ticker;Cotas\nMXRF11;10").ok).toBe(false);
    expect(lerBackup('{"outra":"coisa"}').ok).toBe(false);
  });
});

describe("link para outro aparelho", () => {
  it("ida e volta pelo link, que só usa caracteres seguros em URL", () => {
    const codigo = codificarParaLink(exemplo);
    expect(codigo).toMatch(/^[A-Za-z0-9_-]+$/);
    const r = decodificarLink(codigo);
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.backup.carteira).toEqual(exemplo.carteira);
      expect(r.backup.criterios).toEqual(exemplo.criterios);
      expect(r.backup.plano).toEqual(exemplo.plano);
    }
  });

  it("link quebrado dá erro amigável", () => {
    const r = decodificarLink("isso-nao-e-um-link");
    expect(r.ok).toBe(false);
  });

  it("carteira de 20 fundos cabe em um link curto", () => {
    const grande = montarBackup({ carteira: Array.from({ length: 20 }, (_, i) => ({ ticker: `AB${String.fromCharCode(65 + i)}D11`, cotas: 100 + i, precoMedio: 98.76 })) });
    expect(codificarParaLink(grande).length).toBeLessThan(800);
  });
});

describe("tempoDesde", () => {
  const agora = new Date("2026-12-18T12:00:00Z").getTime();
  it("descreve há quanto tempo", () => {
    expect(tempoDesde(null, agora)).toBe("nunca");
    expect(tempoDesde("2026-12-18T08:00:00Z", agora)).toBe("hoje");
    expect(tempoDesde("2026-12-17T08:00:00Z", agora)).toBe("ontem");
    expect(tempoDesde("2026-12-08T12:00:00Z", agora)).toBe("há 10 dias");
  });
});
