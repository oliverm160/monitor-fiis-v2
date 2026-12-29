import { describe, expect, it } from "vitest";
import { acoesNaUnit, fundamentos, lerCsvCnpj, mapaPapeis, resumirBalanco, type Linha } from "./empresas";

const C = "11.111.111/0001-11";
const dre = (ordem: string, ini: string, cd: string, ds: string, v: number, data = "2026-09-30"): Linha => ({
  CNPJ_CIA: C, DT_REFER: data, VERSAO: "1", ORDEM_EXERC: ordem, DT_INI_EXERC: ini, CD_CONTA: cd, DS_CONTA: ds, VL_CONTA: String(v), ESCALA_MOEDA: "MIL",
});
const bp = (cd: string, ds: string, v: number, data = "2026-09-30"): Linha => ({ CNPJ_CIA: C, DT_REFER: data, VERSAO: "1", ORDEM_EXERC: "ÚLTIMO", CD_CONTA: cd, DS_CONTA: ds, VL_CONTA: String(v), ESCALA_MOEDA: "MIL" });

describe("balanços da CVM", () => {
  it("lê CSV filtrando por CNPJ", () => {
    const t = 'CNPJ_CIA;X\n"11.111.111/0001-11";1\n22.222.222/0001-22;2\n';
    expect(lerCsvCnpj(t, new Set([C]))).toEqual([{ CNPJ_CIA: C, X: "1" }]);
  });

  it("units e mapa de códigos", () => {
    expect(acoesNaUnit("1 ON / 2 PN")).toBe(3);
    expect(acoesNaUnit("1 KLBN3 + 4 KLBN4")).toBe(5);
    const m = mapaPapeis(
      [
        { CNPJ_Companhia: C, Data_Referencia: "2026-01-01", Codigo_Negociacao: "ABCD11", Mercado: "Bolsa", Valor_Mobiliario: "Units", Composicao_BDR_Unit: "1 ON / 4 PN", Nome_Empresarial: "ABC", Data_Fim_Negociacao: "" },
        { CNPJ_Companhia: C, Data_Referencia: "2026-01-01", Codigo_Negociacao: "ABCD3", Mercado: "Bolsa", Valor_Mobiliario: "Ações Ordinárias", Nome_Empresarial: "ABC", Data_Fim_Negociacao: "" },
      ],
      [{ CNPJ_Companhia: C, Setor_Atividade: "Bancos" }],
    );
    expect(m.get("ABCD11")).toMatchObject({ acoesPorPapel: 5, setor: "Bancos" });
    expect(m.get("ABCD3")?.acoesPorPapel).toBe(1);
  });

  it("lucro de 12 meses = acumulado + ano anterior - mesmo período do ano anterior", () => {
    const itr = resumirBalanco(
      {
        dre: [
          dre("ÚLTIMO", "2026-01-01", "3.11", "Lucro/Prejuízo Consolidado do Período", 900),
          dre("ÚLTIMO", "2026-07-01", "3.11", "Lucro/Prejuízo Consolidado do Período", 300),
          dre("ÚLTIMO", "2026-01-01", "3.11.01", "Atribuído a Sócios da Empresa Controladora", 0), // em branco: vale o total
          dre("PENÚLTIMO", "2025-01-01", "3.11", "Lucro/Prejuízo Consolidado do Período", 600),
          dre("ÚLTIMO", "2026-01-01", "3.99.01.01", "ON", 0.0009),
        ],
        bpp: [bp("2.03", "Patrimônio Líquido Consolidado", 5000), bp("2.01.04", "Empréstimos e Financiamentos", 1000), bp("2.02.01", "Empréstimos e Financiamentos", 2000)],
        bpa: [bp("1.01.01", "Caixa e Equivalentes de Caixa", 500), bp("1.01.02", "Aplicações Financeiras", 500)],
        // quantidade informada em milhares: 1.000 "ações" com lucro de R$ 900 mil e LPA de R$ 0,0009 -> 1 milhão de ações
        capital: [{ CNPJ_CIA: C, DT_REFER: "2026-09-30", QT_ACAO_TOTAL_CAP_INTEGR: "1000", QT_ACAO_TOTAL_TESOURO: "0" }],
      },
      false,
    )!;
    expect(itr).toMatchObject({ lucroAno: 900_000, lucroAnoAnterior: 600_000, pl: 5_000_000, divida: 3_000_000, caixa: 1_000_000, acoes: 1_000_000, financeira: false });
    const dfp = resumirBalanco(
      { dre: [dre("ÚLTIMO", "2025-01-01", "3.11", "Lucro/Prejuízo Consolidado do Período", 1000, "2025-12-31"), dre("PENÚLTIMO", "2024-01-01", "3.11", "Lucro/Prejuízo Consolidado do Período", 800, "2025-12-31")], bpp: [], bpa: [], capital: [] },
      true,
    )!;
    const f = fundamentos([itr, dfp])!;
    expect(f.lucro12m).toBe(1_300_000); // 900 + 1000 - 600 (mil)
    expect(f.lucrosAnuais).toEqual([["2024", 800_000], ["2025", 1_000_000]]);
    expect(f.dividaLiquida).toBe(2_000_000);
  });
});
