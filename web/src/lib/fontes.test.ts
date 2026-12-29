import { describe, expect, it } from "vitest";
import { extrairInforme, extrairVP, juntarInformes, lerCsv, tickerDoIsin, vpHa12Meses } from "./cvm";
import { interpretarListaBrapi, montarMercado, oficialConfiavel } from "./mercado";
import { classificarSetor } from "./setores";
import { interpretarDividendos } from "./yahoo";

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
  it("calcula a taxa de administração anual e lê o cadastro", () => {
    const g = lerCsv("CNPJ_Fundo_Classe;Codigo_ISIN;Data_Referencia;Data_Funcionamento;Tipo_Gestao;Nome_Administrador\nA;BRMXRFCTF000;2026-11-01;2012-04-13;Ativa;BTG\n");
    const c = lerCsv(
      "CNPJ_Fundo_Classe;Data_Referencia;Valor_Patrimonial_Cotas;Percentual_Despesas_Taxa_Administracao\n" +
        "A;2026-09-01;9;0.00075\nA;2026-10-01;9;0.00075\nA;2026-11-01;9;0.00075\n",
    );
    expect(extrairInforme(g, c).vps[0]).toMatchObject({ inicio: "2012-04-13", gestao: "Ativa", administrador: "BTG", taxaAdmAno: 0.9 });
  });
  it("lê o número de cotistas", () => {
    const g = lerCsv("CNPJ_Fundo_Classe;Codigo_ISIN\nA;BRMXRFCTF000\n");
    const c = lerCsv("CNPJ_Fundo_Classe;Data_Referencia;Valor_Patrimonial_Cotas;Total_Numero_Cotistas;Patrimonio_Liquido\nA;2026-11-01;9.1;1250000;4000000000\n");
    expect(extrairInforme(g, c).vps[0]).toMatchObject({ cotistas: 1250000, patrimonio: 4000000000 });
  });
});

describe("cotações da brapi (lista pública, sem chave)", () => {
  const json = {
    stocks: [
      { stock: "MXRF11", name: "MAXI RENDA", close: 8.45, volume: 1_000_000, subType: "fii" },
      { stock: "VGIA11", name: "VALORA AGRO", close: 7.68, volume: 100, subType: "fi-agro" },
      { stock: "BOVA11", name: "ISHARES", close: 162.3, volume: 10, subType: "etf" },
      { stock: "XXXX11", name: "SEM PREÇO", close: null, volume: null, subType: "fii" },
      { stock: "PETR4", close: 30, subType: "stock" },
    ],
  };
  it("fica só com FIIs e Fiagros que têm preço", () => {
    const l = interpretarListaBrapi(json);
    expect(l.map((c) => c.ticker)).toEqual(["MXRF11", "VGIA11"]);
    expect(l[0]).toMatchObject({ preco: 8.45, volume: 8_450_000, tipo: "fii" });
  });
  it("resposta vazia ou de erro vira lista vazia", () => {
    expect(interpretarListaBrapi({})).toEqual([]);
  });
});

describe("arquivo de mercado", () => {
  const vp = {
    ticker: "MXRF11",
    cnpj: "A",
    nome: "MAXI RENDA FII",
    vpPorCota: 9.16,
    dataRef: "2026-10-01",
    patrimonio: 5e9,
    cotistas: 1_600_000,
    historicoVP: [
      { mes: "2025-10-01", vp: 9.42 },
      { mes: "2026-10-01", vp: 9.16 },
    ],
    segmento: "Logística",
    composicao: { papel: 75, imoveis: 17, fundos: 14 },
    inicio: "2010-01-01",
    gestao: "Ativa",
    administrador: "ADMINISTRADORA X",
    taxaAdmAno: 0.9,
    divida: { total: 50_000_000, aquisicao: 30_000_000, cri: 0 },
  };
  const informe = {
    vps: [vp],
    proventos: [
      { ticker: "MXRF11", mes: "2024-10-01", porCota: 0.1 }, // mais de 2 anos: fica de fora
      { ticker: "MXRF11", mes: "2026-10-01", porCota: 0.1 },
      { ticker: "MXRF11", mes: "2026-09-01", porCota: 0.1 },
    ],
  };
  const m = montarMercado(
    informe,
    [
      { ticker: "MXRF11", nome: "x", preco: 8.45, volume: 1e7, tipo: "fii" },
      { ticker: "VGIA11", nome: "VALORA", preco: 7.68, volume: null, tipo: "fi-agro" },
    ],
    new Date("2026-12-18T21:30:00Z"),
  );
  it("cruza a cotação com o informe da CVM", () => {
    expect(m.fundos[0]).toMatchObject({ ticker: "MXRF11", nome: "MAXI RENDA FII", preco: 8.45, vp: 9.16, vp12m: 9.42, cotistas: 1_600_000 });
    expect(m.fundos[0].proventos).toEqual([
      ["2026-09-01", 0.1],
      ["2026-10-01", 0.1],
    ]);
  });
  it("leva o histórico de VP, o cadastro e a composição em %", () => {
    expect(m.fundos[0]).toMatchObject({
      historicoVP: [
        ["2025-10-01", 9.42],
        ["2026-10-01", 9.16],
      ],
      gestao: "Ativa",
      taxaAdm: 0.9,
      composicao: { papel: 71, imoveis: 16, fundos: 13 },
      divida: { pct: 1, aquisicao: 0.6, cri: 0 }, // R$ 50 mi de R$ 5 bi
      imoveis: null,
    });
  });
  it("fundo sem informe entra só com a cotação", () => {
    expect(m.fundos[1]).toMatchObject({ ticker: "VGIA11", vp: null, setor: "Fiagro", proventos: [], fonteProventos: null });
  });
  it("sem dado oficial, usa a estimativa da CVM", () => {
    expect(m.fundos[0]).toMatchObject({ fonteProventos: "cvm", proventosAte: null });
  });
  it("com dado oficial, ele substitui a estimativa da CVM", () => {
    const oficiais = new Map<string, [string, number][]>([
      ["MXRF11", [["2024-01-02", 0.1], ["2026-11-03", 0.095], ["2026-12-01", 0.095]]],
    ]);
    const o = montarMercado(informe, [{ ticker: "MXRF11", nome: "x", preco: 8.45, volume: 1e7, tipo: "fii" }], new Date("2026-12-18T21:30:00Z"), oficiais);
    expect(o.fundos[0]).toMatchObject({
      fonteProventos: "oficial",
      proventosAte: "2026-12-18",
      proventos: [["2026-11-03", 0.095], ["2026-12-01", 0.095]], // o de 2024 é antigo demais
    });
  });
});

describe("proventos oficiais estranhos", () => {
  const agora = new Date("2026-12-18T21:30:00Z");
  it("recusa proventos que somam mais de 40% do preço em 12 meses", () => {
    expect(oficialConfiavel([["2026-01-02", 15.3], ["2026-04-08", 76.5]], 3.3, agora)).toBe(false); // base antiga do desdobramento
    expect(oficialConfiavel([["2026-11-03", 0.095], ["2026-12-01", 0.095]], 8.45, agora)).toBe(true);
    expect(oficialConfiavel([["2024-01-02", 50]], 8.45, agora)).toBe(true); // antigo: não conta
  });
});

describe("Yahoo Finance (proventos oficiais)", () => {
  it("lê data ex no horário de Brasília e soma pagamentos do mesmo dia", () => {
    const json = {
      chart: {
        result: [
          {
            events: {
              dividends: {
                a: { amount: 0.095, date: 1796137200 }, // 2026-12-01 15:00 UTC
                b: { amount: 0.1, date: 1793458800 }, // 2026-10-31 15:00 UTC
                c: { amount: 0.02, date: 1796137200 }, // extra no mesmo dia
                d: { amount: 0, date: 1790000000 }, // zerado: ignora
              },
            },
          },
        ],
      },
    };
    expect(interpretarDividendos(json)).toEqual([
      ["2026-10-31", 0.1],
      ["2026-12-01", 0.115],
    ]);
  });
  it("resposta sem proventos ou com erro vira lista vazia", () => {
    expect(interpretarDividendos({ chart: { result: null, error: { code: "Not Found" } } })).toEqual([]);
    expect(interpretarDividendos({})).toEqual([]);
  });
});

describe("setores", () => {
  it("usa o setor conferido dos fundos conhecidos", () => {
    expect(classificarSetor("MXRF11", "Logística", null)).toEqual({ setor: "Papel (CRI)", estimado: false });
  });
  it("estima pela composição da carteira", () => {
    expect(classificarSetor("AAAA11", "Outros", { papel: 90, imoveis: 0, fundos: 10 })).toEqual({ setor: "Papel (CRI)", estimado: true });
    expect(classificarSetor("AAAA11", "Outros", { papel: 5, imoveis: 0, fundos: 95 }).setor).toBe("Fundo de Fundos");
    expect(classificarSetor("AAAA11", "Shoppings", { papel: 2, imoveis: 130, fundos: 20 }).setor).toBe("Shoppings");
    expect(classificarSetor("AAAA11", "Escritórios", { papel: 0, imoveis: 100, fundos: 0 }).setor).toBe("Lajes Corporativas");
    expect(classificarSetor("AAAA11", "Multicategoria", { papel: 40, imoveis: 30, fundos: 30 }).setor).toBe("Híbrido");
  });
});
