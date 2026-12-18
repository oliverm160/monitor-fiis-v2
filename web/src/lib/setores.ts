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
