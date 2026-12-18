import type { Composicao } from "./cvm";

/** Setor conferido à mão dos fundos mais conhecidos. Os demais têm o setor estimado. */
export const SETORES_CONHECIDOS: Record<string, string> = {
  HGLG11: "Logística",
  BTLG11: "Logística",
  XPLG11: "Logística",
  BRCO11: "Logística",
  GGRC11: "Logística",
  LVBI11: "Logística",
  VILG11: "Logística",
  MXRF11: "Papel (CRI)",
  CPTS11: "Papel (CRI)",
  KNCR11: "Papel (CRI)",
  KNIP11: "Papel (CRI)",
  KNSC11: "Papel (CRI)",
  KNHY11: "Papel (CRI)",
  RECR11: "Papel (CRI)",
  IRDM11: "Papel (CRI)",
  HGCR11: "Papel (CRI)",
  VRTA11: "Papel (CRI)",
  RBRR11: "Papel (CRI)",
  VGIR11: "Papel (CRI)",
  VGIA11: "Fiagro",
  VISC11: "Shoppings",
  XPML11: "Shoppings",
  HGBS11: "Shoppings",
  HSML11: "Shoppings",
  HGRU11: "Renda Urbana",
  TRXF11: "Renda Urbana",
  KNRI11: "Híbrido",
  HGRE11: "Lajes Corporativas",
  PVBI11: "Lajes Corporativas",
  JSRE11: "Lajes Corporativas",
  BRCR11: "Lajes Corporativas",
  RCRB11: "Lajes Corporativas",
  BCFF11: "Fundo de Fundos",
  KFOF11: "Fundo de Fundos",
  RBRF11: "Fundo de Fundos",
};

const POR_SEGMENTO: Record<string, string> = {
  Logística: "Logística",
  Shoppings: "Shoppings",
  Escritórios: "Lajes Corporativas",
  "Lajes Corporativas": "Lajes Corporativas",
  Hospital: "Renda Urbana",
  Varejo: "Renda Urbana",
  Educacional: "Renda Urbana",
  Residencial: "Residencial",
  Hotel: "Hotel",
};

/**
 * Setor de um fundo: o conferido à mão; senão, estimado pela composição da carteira
 * (CRI = papel, cotas de outros FIIs = fundo de fundos, imóveis = segmento informado à CVM).
 */
export function classificarSetor(
  ticker: string,
  segmento: string,
  composicao: Composicao | null,
  tipoBolsa?: string,
): { setor: string; estimado: boolean } {
  if (SETORES_CONHECIDOS[ticker]) return { setor: SETORES_CONHECIDOS[ticker], estimado: false };
  if (tipoBolsa === "fi-agro") return { setor: "Fiagro", estimado: false };
  const total = composicao ? composicao.papel + composicao.imoveis + composicao.fundos : 0;
  if (composicao && total > 0) {
    if (composicao.papel / total >= 0.6) return { setor: "Papel (CRI)", estimado: true };
    if (composicao.fundos / total >= 0.6) return { setor: "Fundo de Fundos", estimado: true };
    if (composicao.imoveis / total < 0.5) return { setor: "Híbrido", estimado: true };
  }
  return { setor: POR_SEGMENTO[segmento] ?? "Híbrido", estimado: true };
}

/** O que é cada setor e o que observar antes de comprar. */
export const SOBRE_SETOR: Record<string, { oQueE: string; observe: string[] }> = {
  "Papel (CRI)": {
    oQueE: "Empresta dinheiro ao mercado imobiliário comprando CRIs (dívidas com garantia de imóveis). A renda vem dos juros e da correção (IPCA ou CDI).",
    observe: [
      "Indexador: CRIs atrelados ao CDI pagam mais com juros altos; os de IPCA, com inflação alta.",
      "Qualidade dos devedores e garantias: high grade (empresas sólidas) é mais seguro que high yield.",
      "Inadimplência e renegociações no relatório gerencial.",
      "P/VP acima de 1 em fundo de papel raramente compensa: você paga mais pelo mesmo crédito.",
    ],
  },
  Logística: {
    oQueE: "Dono de galpões alugados a empresas de transporte, comércio eletrônico e indústria.",
    observe: [
      "Vacância (galpões vazios) e onde ficam: perto de capitais é melhor.",
      "Contratos atípicos (longos e com multa alta) dão mais segurança.",
      "Concentração em poucos inquilinos aumenta o risco.",
    ],
  },
  Shoppings: {
    oQueE: "Dono de participações em shopping centers. Recebe aluguel mínimo mais uma parte das vendas das lojas.",
    observe: [
      "Vendas por m² e inadimplência dos lojistas.",
      "Dezembro costuma ter renda maior (aluguel em dobro e vendas de Natal): não conte com isso o ano todo.",
      "Shoppings dominantes na região resistem melhor às crises.",
    ],
  },
  "Lajes Corporativas": {
    oQueE: "Dono de andares de prédios de escritório alugados a empresas.",
    observe: [
      "Vacância: escritórios vazios são o maior risco do setor.",
      "Localização: regiões nobres de São Paulo e Rio se recuperam mais rápido.",
      "Contratos vencendo em breve podem virar saída de inquilino ou aluguel menor.",
    ],
  },
  "Renda Urbana": {
    oQueE: "Dono de imóveis alugados a varejistas, bancos, hospitais e escolas, geralmente com contratos longos.",
    observe: [
      "Prazo dos contratos e se são atípicos.",
      "Saúde financeira dos inquilinos: poucos inquilinos grandes concentram o risco.",
    ],
  },
  "Fundo de Fundos": {
    oQueE: "Compra cotas de outros FIIs. É uma carteira diversificada pronta, com um gestor escolhendo os fundos.",
    observe: [
      "Comprar com P/VP abaixo de 1 dá um desconto duplo (no fundo e nos fundos que ele tem).",
      "Parte da renda pode vir de ganho com venda de cotas, que não se repete todo mês.",
      "Você paga duas taxas: a do fundo e as dos fundos que ele compra.",
    ],
  },
  Híbrido: {
    oQueE: "Mistura imóveis de setores diferentes e às vezes CRIs. O setor marcado com * é uma estimativa.",
    observe: ["Veja no relatório gerencial a divisão por setor e por inquilino.", "Fundos maiores e com gestão conhecida costumam diversificar melhor."],
  },
  Residencial: {
    oQueE: "Dono de imóveis residenciais para aluguel ou de projetos de incorporação.",
    observe: ["Fundos de incorporação têm renda irregular: dependem da venda das unidades.", "Vacância e prazo dos aluguéis."],
  },
  Hotel: {
    oQueE: "Dono de hotéis. A renda acompanha a ocupação e as diárias.",
    observe: ["Renda muito sensível a crises e ao turismo.", "Prefira quando a ocupação está estável há vários meses."],
  },
  Fiagro: {
    oQueE: "Fundo do agronegócio: crédito a produtores (CRA) ou terras agrícolas.",
    observe: ["Clima, safra e preço das commodities afetam os devedores.", "Os informes dos Fiagros não estão na mesma base da CVM usada aqui: confira os dados no site do fundo."],
  },
};
