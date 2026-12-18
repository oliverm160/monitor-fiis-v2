import { describe, expect, it } from "vitest";
import { extrairInforme, extrairVP, lerCsv, tickerDoIsin, vpHa12Meses } from "./cvm";
import { interpretarBrapi } from "./cotacoes";
import { juntarInformes } from "./sincronizar";
import { interpretarChart } from "./yahoo";

describe("CVM", () => {
  it("converte ISIN em ticker", () => {
    expect(tickerDoIsin("BRHGLGCTF004")).toBe("HGLG11");
    expect(tickerDoIsin("BRPETRACNPR6")).toBeNull();
  });

  it("lê CSV com ; e aspas", () => {
    expect(lerCsv('A;B\n"x;y";2\n')).toEqual([{ A: "x;y", B: "2" }]);
  });

  it("pega o VP do informe mais recente e da maior versão", () => {
    const geral = lerCsv(
      "CNPJ_Fundo_Classe;Data_Referencia;Nome_Fundo_Classe;Codigo_ISIN\n" +
        "11.111.111/0001-11;2026-10-01;FUNDO A;BRAAAACTF001\n" +
        "22.222.222/0001-22;2026-10-01;FUNDO B;BRBBBBCTF002\n",
    );
    const comp = lerCsv(
      "CNPJ_Fundo_Classe;Data_Referencia;Versao;Valor_Patrimonial_Cotas;Patrimonio_Liquido;Cotas_Emitidas\n" +
        "11.111.111/0001-11;2026-09-01;1;100.5;;\n" +
        "11.111.111/0001-11;2026-10-01;1;101.0;;\n" +
        "11.111.111/0001-11;2026-10-01;2;101.7;;\n" +
        "22.222.222/0001-22;2026-10-01;1;;1000;100\n",
    );
    const vps = extrairVP(geral, comp).sort((a, b) => a.ticker.localeCompare(b.ticker));
    expect(vps).toMatchObject([
      { ticker: "AAAA11", cnpj: "11.111.111/0001-11", nome: "FUNDO A", vpPorCota: 101.7, dataRef: "2026-10-01" },
      { ticker: "BBBB11", cnpj: "22.222.222/0001-22", nome: "FUNDO B", vpPorCota: 10, dataRef: "2026-10-01", patrimonio: 1000 },
    ]);
    expect(vps[0].historicoVP).toEqual([
      { mes: "2026-09-01", vp: 100.5 },
      { mes: "2026-10-01", vp: 101.7 },
    ]);
  });

  it("quando dois CNPJs declaram o mesmo ISIN, fica o de maior patrimônio", () => {
    const geral = lerCsv("CNPJ_Fundo_Classe;Nome_Fundo_Classe;Codigo_ISIN\nA;XP MALLS;BRXPMLCTF000\nB;PENINSULA;BRXPMLCTF000\n");
    const comp = lerCsv(
      "CNPJ_Fundo_Classe;Data_Referencia;Valor_Patrimonial_Cotas;Patrimonio_Liquido\n" +
        "A;2026-11-01;112.4;6000000000\nB;2026-11-01;22644.2;50000000\n",
    );
    const vps = extrairVP(geral, comp);
    expect(vps).toHaveLength(1);
    expect(vps[0]).toMatchObject({ ticker: "XPML11", nome: "XP MALLS", vpPorCota: 112.4 });
  });

  it("aceita os nomes antigos de coluna (CNPJ_Fundo)", () => {
    const geral = lerCsv("CNPJ_Fundo;Nome_Fundo;Codigo_ISIN\n1;F;BRCCCCCTF000\n");
    const comp = lerCsv("CNPJ_Fundo;Data_Referencia;Valor_Patrimonial_Cotas\n1;2024-05-01;9.8\n");
    expect(extrairVP(geral, comp)[0]).toMatchObject({ ticker: "CCCC11", vpPorCota: 9.8 });
  });
});

describe("Yahoo", () => {
  it("interpreta preço e proventos", () => {
    const c = interpretarChart("HGLG11", {
      chart: {
        result: [
          {
            meta: { regularMarketPrice: 158.2 },
            events: {
              dividends: {
                "1": { amount: 1.1, date: Date.UTC(2026, 10, 14) / 1000 },
                "0": { amount: 1.1, date: Date.UTC(2026, 9, 14) / 1000 },
              },
            },
          },
        ],
      },
    });
    expect(c.preco).toBe(158.2);
    expect(c.proventos.map((p) => p.data)).toEqual(["2026-10-14", "2026-11-14"]);
  });
  it("trata ticker inexistente", () => {
    const c = interpretarChart("XXXX11", { chart: { result: undefined, error: { description: "No data found" } } });
    expect(c.preco).toBeNull();
    expect(c.erro).toBe("No data found");
  });
});

describe("proventos pelo informe da CVM", () => {
  const geral = lerCsv("CNPJ_Fundo_Classe;Nome_Fundo_Classe;Codigo_ISIN\nA;MAXI RENDA;BRMXRFCTF008\n");
  const comp = lerCsv(
    "CNPJ_Fundo_Classe;Data_Referencia;Versao;Valor_Patrimonial_Cotas;Percentual_Dividend_Yield_Mes\n" +
      "A;2026-09-01;1;9.353;0.010614\n" +
      "A;2026-10-01;1;9.20;0.009\n" +
      "A;2026-10-01;2;9.164;0.010443\n" +
      "A;2026-11-01;1;9.1;-0.001\n",
  );
  const { vps, proventos } = extrairInforme(geral, comp);
  it("provento = DY do mês x VP, usando a versão mais nova", () => {
    const out = proventos.find((p) => p.mes === "2026-10-01")!;
    expect(out.porCota).toBeCloseTo(0.0957, 3);
    expect(proventos).toHaveLength(3);
  });
  it("DY negativo (ajuste contábil) vira zero", () => {
    expect(proventos.find((p) => p.mes === "2026-11-01")!.porCota).toBe(0);
  });
  it("DY zero no informe mais recente é ignorado (mês ainda não fechado)", () => {
    const c2 = lerCsv("CNPJ_Fundo_Classe;Data_Referencia;Valor_Patrimonial_Cotas;Percentual_Dividend_Yield_Mes\nA;2026-10-01;8.4;0.012\nA;2026-11-01;8.27;0\n");
    const r = extrairInforme(geral, c2);
    expect(r.proventos.map((p) => p.mes)).toEqual(["2026-10-01"]);
    expect(r.vps[0].vpPorCota).toBe(8.27);
  });
  it("VP é o do informe mais recente", () => {
    expect(vps[0]).toMatchObject({ ticker: "MXRF11", vpPorCota: 9.1, dataRef: "2026-11-01" });
  });
  it("junta dois anos priorizando o VP mais novo", () => {
    const velho = { vps: [{ ...vps[0], vpPorCota: 10, dataRef: "2025-12-01" }], proventos: [{ ticker: "MXRF11", mes: "2025-12-01", porCota: 0.1 }] };
    const j = juntarInformes(velho, { vps, proventos });
    expect(j.vps[0].vpPorCota).toBe(9.1);
    expect(j.proventos).toHaveLength(4);
  });
  it("junta o histórico de VP dos dois anos e acha o VP de 12 meses antes", () => {
    const velho = { vps: [{ ...vps[0], dataRef: "2025-11-01", historicoVP: [{ mes: "2025-11-01", vp: 9.5 }] }], proventos: [] };
    const j = juntarInformes(velho, { vps, proventos });
    expect(j.vps[0].historicoVP[0]).toEqual({ mes: "2025-11-01", vp: 9.5 });
    expect(vpHa12Meses(j.vps[0])).toBe(9.5);
    expect(vpHa12Meses(vps[0])).toBeNull();
  });
  it("lê o número de cotistas", () => {
    const g = lerCsv("CNPJ_Fundo_Classe;Codigo_ISIN\nA;BRMXRFCTF000\n");
    const c = lerCsv("CNPJ_Fundo_Classe;Data_Referencia;Valor_Patrimonial_Cotas;Total_Numero_Cotistas;Patrimonio_Liquido\nA;2026-11-01;9.1;1250000;4000000000\n");
    expect(extrairInforme(g, c).vps[0]).toMatchObject({ cotistas: 1250000, patrimonio: 4000000000 });
  });
});

describe("brapi", () => {
  it("lê a cotação", () => {
    expect(interpretarBrapi("MXRF11", { results: [{ symbol: "MXRF11", regularMarketPrice: 9.42 }] }).preco).toBe(9.42);
  });
  it("trata erro", () => {
    expect(interpretarBrapi("MXRF11", { message: "Token inválido" })).toMatchObject({ preco: null, erro: "Token inválido" });
  });
});
