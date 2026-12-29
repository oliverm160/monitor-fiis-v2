// Vacância e inadimplência dos imóveis, do Informe Trimestral de FII da CVM (dados abertos).
// Fonte: https://dados.cvm.gov.br/dataset/fii-doc-inf_trimestral  (arquivo "imovel")
import { unzipSync } from "fflate";
import { lerCsv } from "./cvm";

/** Situação dos imóveis prontos para renda no último informe trimestral. Percentuais de 0 a 100. */
export type Imoveis = {
  data: string; // trimestre (AAAA-MM-DD)
  quantidade: number; // imóveis prontos para renda
  vacancia: number | null; // média ponderada pela área (ou simples, sem área)
  inadimplencia: number | null; // média ponderada pela fatia da receita
  anterior: { data: string; vacancia: number | null } | null; // trimestre anterior, para ver a tendência
  duvidoso: boolean; // o fundo preencheu o informe de um jeito que não bate (ex.: ocupação no lugar da vacância)
};

const num = (s: string | undefined) => {
  const v = Number((s ?? "").replace(",", "."));
  return s && s.trim() !== "" && Number.isFinite(v) ? v : null;
};
const arred = (v: number) => Math.round(v * 10) / 10;

type Linha = { vac: number | null; inad: number | null; area: number | null; receita: number | null };

function media(itens: { v: number; peso: number | null }[]): number | null {
  if (!itens.length) return null;
  const comPeso = itens.filter((i) => i.peso !== null && i.peso > 0);
  const base = comPeso.length === itens.length ? comPeso : itens.map((i) => ({ ...i, peso: 1 }));
  const total = base.reduce((s, i) => s + i.peso!, 0);
  return total > 0 ? arred((base.reduce((s, i) => s + i.v * i.peso!, 0) / total) * 100) : null;
}

// A CVM pede fração (0,05 = 5%); alguns fundos mandam em % e outros põem valores em reais (descartados)
const pct = (v: number | null) => (v === null || v < 0 || v > 100 ? null : v > 1 ? v / 100 : v);

function resumir(linhas: Linha[]) {
  // Imóvel "quase todo vago" que ainda gera receita não existe: é sinal de que o fundo informou a ocupação
  const contraditorio = linhas.filter((l) => (pct(l.vac) ?? 0) >= 0.8 && (l.receita ?? 0) >= 0.005).length;
  const valoresInvalidos = linhas.filter((l) => l.inad !== null && pct(l.inad) === null).length;
  return {
    vacancia: media(linhas.flatMap((l) => (pct(l.vac) === null ? [] : [{ v: pct(l.vac)!, peso: l.area }]))),
    // Com algum valor em reais no lugar de %, a média de inadimplência não vale
    inadimplencia: valoresInvalidos ? null : media(linhas.flatMap((l) => (pct(l.inad) === null ? [] : [{ v: pct(l.inad)!, peso: l.receita }]))),
    duvidoso: contraditorio >= Math.max(1, linhas.length * 0.3),
  };
}

/** Por CNPJ: vacância e inadimplência do último trimestre (e a vacância do anterior). */
export function extrairImoveis(linhas: Record<string, string>[]): Map<string, Imoveis> {
  // CNPJ -> trimestre -> { versao, imóveis }
  const porCnpj = new Map<string, Map<string, { versao: number; itens: Linha[] }>>();
  for (const l of linhas) {
    if (!(l.Classe ?? "").toLowerCase().includes("renda acabados")) continue;
    const cnpj = l.CNPJ_Fundo_Classe ?? l.CNPJ_Fundo;
    const data = l.Data_Referencia;
    if (!cnpj || !data) continue;
    const versao = num(l.Versao) ?? 1;
    const tri = porCnpj.get(cnpj) ?? new Map();
    const atual = tri.get(data);
    const item: Linha = { vac: num(l.Percentual_Vacancia), inad: num(l.Percentual_Inadimplencia), area: num(l.Area), receita: num(l.Percentual_Receitas_FII) };
    if (!atual || versao > atual.versao) tri.set(data, { versao, itens: [item] });
    else if (versao === atual.versao) atual.itens.push(item);
    porCnpj.set(cnpj, tri);
  }
  const saida = new Map<string, Imoveis>();
  for (const [cnpj, tri] of porCnpj) {
    const datas = [...tri.keys()].sort();
    const ultima = datas.at(-1)!;
    const r = resumir(tri.get(ultima)!.itens);
    const ant = datas.length > 1 ? datas.at(-2)! : null;
    saida.set(cnpj, {
      data: ultima,
      quantidade: tri.get(ultima)!.itens.length,
      ...r,
      anterior: ant && !resumir(tri.get(ant)!.itens).duvidoso ? { data: ant, vacancia: resumir(tri.get(ant)!.itens).vacancia } : null,
    });
  }
  return saida;
}

/** Junta dois anos: fica o trimestre mais novo de cada fundo. */
export function juntarImoveis(a: Map<string, Imoveis>, b: Map<string, Imoveis>): Map<string, Imoveis> {
  const r = new Map(a);
  for (const [cnpj, i] of b) {
    const velho = r.get(cnpj);
    if (!velho || i.data >= velho.data)
      r.set(cnpj, i.anterior || !velho || velho.duvidoso ? i : { ...i, anterior: { data: velho.data, vacancia: velho.vacancia } });
  }
  return r;
}

export async function baixarImoveisCVM(ano: number): Promise<Map<string, Imoveis>> {
  const res = await fetch(`https://dados.cvm.gov.br/dados/FII/DOC/INF_TRIMESTRAL/DADOS/inf_trimestral_fii_${ano}.zip`);
  if (!res.ok) throw new Error(`CVM respondeu HTTP ${res.status} para o trimestral de ${ano}`);
  const arquivos = unzipSync(new Uint8Array(await res.arrayBuffer()), { filter: (f) => /^inf_trimestral_fii_imovel_\d{4}\.csv$/i.test(f.name) });
  const nome = Object.keys(arquivos)[0];
  if (!nome) throw new Error("Arquivo de imóveis não encontrado no zip da CVM");
  return extrairImoveis(lerCsv(new TextDecoder("latin1").decode(arquivos[nome])));
}
