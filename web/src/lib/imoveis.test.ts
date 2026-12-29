import { describe, expect, it } from "vitest";
import { lerCsv } from "./cvm";
import { extrairImoveis, juntarImoveis } from "./imoveis";

const CAB = "CNPJ_Fundo_Classe;Data_Referencia;Versao;Classe;Nome_Imovel;Area;Percentual_Vacancia;Percentual_Inadimplencia;Percentual_Receitas_FII";
const csv = (linhas: string[]) => lerCsv([CAB, ...linhas].join("\n"));

describe("vacância e inadimplência (informe trimestral)", () => {
  const linhas = csv([
    // trimestre anterior: só um galpão, 20% vago
    "11.111.111/0001-11;2026-06-30;1;Imóveis para renda acabados;Galpão A;1000;0.2;0;1",
    // último trimestre: versão 1 é substituída pela 2
    "11.111.111/0001-11;2026-09-30;1;Imóveis para renda acabados;Galpão A;1000;0.9;0.9;1",
    "11.111.111/0001-11;2026-09-30;2;Imóveis para renda acabados;Galpão A;1000;0.1;0.02;0.75",
    "11.111.111/0001-11;2026-09-30;2;Imóveis para renda acabados;Galpão B;3000;0;0;0.25",
    // imóvel para venda não conta
    "11.111.111/0001-11;2026-09-30;2;Imóveis para venda acabados;Lote;9999;1;1;0",
    // fundo sem área: média simples; percentual mandado em % (5 = 5%)
    "22.222.222/0001-22;2026-09-30;1;Imóveis para renda acabados;Loja;;5;;",
    "22.222.222/0001-22;2026-09-30;1;Imóveis para renda acabados;Loja 2;;0.15;;",
  ]);

  it("média pela área, inadimplência pela receita, última versão", () => {
    const r = extrairImoveis(linhas);
    expect(r.get("11.111.111/0001-11")).toEqual({
      data: "2026-09-30",
      quantidade: 2,
      vacancia: 2.5, // (10% x 1000 + 0% x 3000) / 4000
      inadimplencia: 1.5, // 2% x 0,75
      anterior: { data: "2026-06-30", vacancia: 20 },
      duvidoso: false,
    });
    expect(r.get("22.222.222/0001-22")).toMatchObject({ vacancia: 10, inadimplencia: null, anterior: null });
  });

  it("marca como duvidoso quem informou a ocupação no lugar da vacância e ignora reais no lugar de %", () => {
    const r = extrairImoveis(
      csv([
        "33.333.333/0001-33;2026-09-30;1;Imóveis para renda acabados;Shopping A;100;1;0;0.6",
        "33.333.333/0001-33;2026-09-30;1;Imóveis para renda acabados;Shopping B;100;0.97;0;0.4",
        "44.444.444/0001-44;2026-09-30;1;Imóveis para renda acabados;Loja;100;0;93000;0.5",
        "44.444.444/0001-44;2026-09-30;1;Imóveis para renda acabados;Loja vaga;100;1;0;0",
      ]),
    );
    expect(r.get("33.333.333/0001-33")?.duvidoso).toBe(true);
    expect(r.get("44.444.444/0001-44")).toMatchObject({ duvidoso: false, vacancia: 50, inadimplencia: null });
  });

  it("junta anos ficando com o trimestre mais novo", () => {
    const velho = extrairImoveis(csv(["11.111.111/0001-11;2025-12-31;1;Imóveis para renda acabados;A;1;0.3;0;1"]));
    const novo = extrairImoveis(csv(["11.111.111/0001-11;2026-03-31;1;Imóveis para renda acabados;A;1;0.1;0;1"]));
    expect(juntarImoveis(velho, novo).get("11.111.111/0001-11")).toMatchObject({ data: "2026-03-31", vacancia: 10, anterior: { data: "2025-12-31", vacancia: 30 } });
  });
});
