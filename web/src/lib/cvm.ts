// Lê o Informe Mensal de FII publicado pela CVM (dados abertos) e extrai o VP por cota.
// Fonte: https://dados.cvm.gov.br/dataset/fii-doc-inf_mensal
import { unzipSync } from "fflate";

export type VPFundo = {
  ticker: string;
  cnpj: string;
  nome: string;
  vpPorCota: number;
  dataRef: string;
  patrimonio: number; // patrimônio líquido (R$) no último informe
  cotistas: number | null; // total de cotistas no último informe
  historicoVP: { mes: string; vp: number }[]; // VP por cota em cada mês informado (AAAA-MM-DD)
  segmento: string; // segmento declarado à CVM (pouco confiável sozinho)
  composicao: Composicao | null; // onde o dinheiro do fundo está aplicado, no último informe
  inicio: string | null; // data de início de funcionamento (AAAA-MM-DD)
  gestao: string | null; // "Ativa" ou "Passiva"
  administrador: string | null;
  taxaAdmAno: number | null; // despesa com taxa de administração, % do patrimônio ao ano
  divida: Divida | null; // obrigações do fundo no último informe (R$)
};

/** Obrigações (R$): total sem proventos e taxas a pagar; compra de imóveis a prazo; CRI emitidos pelo fundo. */
export type Divida = { total: number; aquisicao: number; cri: number };

/** Valores (R$) aplicados em cada tipo de ativo. */
export type Composicao = { papel: number; imoveis: number; fundos: number };

/** Divide uma linha CSV com separador ";" respeitando aspas. */
function dividirLinha(linha: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (const ch of linha) {
    if (ch === '"') aspas = !aspas;
    else if (ch === ";" && !aspas) {
      out.push(atual);
      atual = "";
    } else atual += ch;
  }
  out.push(atual);
  return out;
}

export function lerCsv(texto: string): Record<string, string>[] {
  const linhas = texto.split(/\r?\n/).filter((l) => l.trim() !== "");
  if (linhas.length === 0) return [];
  const cab = dividirLinha(linhas[0]).map((c) => c.trim());
  return linhas.slice(1).map((l) => {
    const v = dividirLinha(l);
    return Object.fromEntries(cab.map((c, i) => [c, (v[i] ?? "").trim()]));
  });
}

/** Acha uma coluna pelo prefixo (a CVM já renomeou colunas, ex.: CNPJ_Fundo -> CNPJ_Fundo_Classe). */
function coluna(linha: Record<string, string>, ...prefixos: string[]): string {
  for (const p of prefixos) {
    const k = Object.keys(linha).find((c) => c === p) ?? Object.keys(linha).find((c) => c.startsWith(p));
    if (k && linha[k] !== "") return linha[k];
  }
  return "";
}

const num = (s: string) => Number(s.replace(",", "."));

/** ISIN de cota de FII: BR + 4 letras do código + "CTF" ... -> ticker XXXX11. */
export function tickerDoIsin(isin: string): string | null {
  const m = /^BR([A-Z]{4})CTF/.exec(isin.toUpperCase());
  return m ? `${m[1]}11` : null;
}

export type ProventoCVM = { ticker: string; mes: string; porCota: number }; // mes = AAAA-MM-01
export type InformeCVM = { vps: VPFundo[]; proventos: ProventoCVM[] };

/**
 * Cruza o arquivo "geral" (ISIN, nome) com o "complemento" (VP e DY do mês) e devolve:
 * - o VP mais recente de cada fundo;
 * - o provento mensal estimado por cota = DY do mês x VP do mês (a CVM informa o DY em fração).
 */
export function extrairInforme(
  geral: Record<string, string>[],
  complemento: Record<string, string>[],
  ativoPassivo: Record<string, string>[] = [],
): InformeCVM {
  type Cadastro = { ticker: string; nome: string; segmento: string; data: string; inicio: string; gestao: string; administrador: string };
  const isinPorCnpj = new Map<string, Cadastro>();
  for (const l of geral) {
    const ticker = tickerDoIsin(coluna(l, "Codigo_ISIN"));
    const cnpj = coluna(l, "CNPJ_Fundo_Classe", "CNPJ_Fundo");
    const data = coluna(l, "Data_Referencia");
    const atual = isinPorCnpj.get(cnpj);
    if (ticker && cnpj && (!atual || data >= atual.data))
      isinPorCnpj.set(cnpj, {
        ticker,
        nome: coluna(l, "Nome_Fundo_Classe", "Nome_Fundo"),
        segmento: coluna(l, "Segmento_Atuacao"),
        data,
        inicio: coluna(l, "Data_Funcionamento"),
        gestao: coluna(l, "Tipo_Gestao"),
        administrador: coluna(l, "Nome_Administrador"),
      });
  }

  const composicaoPorCnpj = new Map<string, { data: string; versao: number; c: Composicao; d: Divida }>();
  const soma = (l: Record<string, string>, cols: string[]) => cols.reduce((s, c) => s + (num(l[c] ?? "") || 0), 0);
  for (const l of ativoPassivo) {
    const cnpj = coluna(l, "CNPJ_Fundo_Classe", "CNPJ_Fundo");
    const data = coluna(l, "Data_Referencia");
    const versao = num(coluna(l, "Versao") || "1");
    const atual = composicaoPorCnpj.get(cnpj);
    if (!cnpj || (atual && (data < atual.data || (data === atual.data && versao <= atual.versao)))) continue;
    composicaoPorCnpj.set(cnpj, {
      data,
      versao,
      c: {
        papel: soma(l, ["CRI", "CRI_CRA", "LCI", "LCI_LCA", "LIG", "Letras_Hipotecarias", "Debentures", "Notas_Promissorias"]),
        imoveis: soma(l, ["Direitos_Bens_Imoveis", "Acoes_Sociedades_Atividades_FII", "Cotas_Sociedades_Atividades_FII"]),
        fundos: soma(l, ["FII"]),
      },
      // Passivo sem o que é do dia a dia (proventos e taxas a pagar): o que sobra são dívidas e obrigações de verdade
      d: {
        total: Math.max(0, soma(l, ["Total_Passivo"]) - soma(l, ["Rendimentos_Distribuir", "Taxa_Administracao_Pagar", "Taxa_Performance_Pagar"])),
        aquisicao: soma(l, ["Obrigacoes_Aquisicao_Imoveis"]),
        cri: soma(l, ["Obrigacoes_Securitizacao_Recebiveis"]),
      },
    });
  }

  // Por CNPJ e mês, fica a maior versão do informe (reenvios corrigem os anteriores)
  type Mes = { versao: number; vp: number; pl: number; cotistas: number | null; dy: number | null; taxaAdm: number | null };
  const porCnpj = new Map<string, Map<string, Mes>>();
  for (const l of complemento) {
    const cnpj = coluna(l, "CNPJ_Fundo_Classe", "CNPJ_Fundo");
    const data = coluna(l, "Data_Referencia");
    const versao = num(coluna(l, "Versao") || "1");
    const pl = num(coluna(l, "Patrimonio_Liquido")) || 0;
    let vp = num(coluna(l, "Valor_Patrimonial_Cotas"));
    if (!(vp > 0)) {
      const cotas = num(coluna(l, "Cotas_Emitidas"));
      vp = pl > 0 && cotas > 0 ? pl / cotas : 0;
    }
    if (!cnpj || !data || !(vp > 0)) continue;
    const dyTxt = coluna(l, "Percentual_Dividend_Yield_Mes");
    const cotistas = num(coluna(l, "Total_Numero_Cotistas"));
    const taxaTxt = coluna(l, "Percentual_Despesas_Taxa_Administracao");
    const taxaAdm = taxaTxt === "" ? null : num(taxaTxt);
    const meses = porCnpj.get(cnpj) ?? new Map<string, Mes>();
    const atual = meses.get(data);
    if (!atual || versao > atual.versao) meses.set(data, {
        versao,
        vp,
        pl,
        cotistas: cotistas > 0 ? cotistas : null,
        dy: dyTxt === "" ? null : num(dyTxt),
        taxaAdm: taxaAdm !== null && Number.isFinite(taxaAdm) && taxaAdm >= 0 ? taxaAdm : null,
      });
    porCnpj.set(cnpj, meses);
  }

  // Na base da CVM, às vezes mais de um CNPJ declara o mesmo ISIN (erro de cadastro de
  // fundos pequenos). Nesse caso fica o de maior patrimônio, que é o fundo listado em bolsa.
  const escolhido = new Map<string, { cnpj: string; nome: string; pl: number }>();
  for (const [cnpj, meses] of porCnpj) {
    const info = isinPorCnpj.get(cnpj);
    if (!info) continue;
    const ultimo = [...meses.entries()].sort(([a], [b]) => b.localeCompare(a))[0][1];
    const atual = escolhido.get(info.ticker);
    if (!atual || ultimo.pl > atual.pl) escolhido.set(info.ticker, { cnpj, nome: info.nome, pl: ultimo.pl });
  }

  const vps: VPFundo[] = [];
  const proventos: ProventoCVM[] = [];
  for (const [ticker, e] of escolhido) {
    const meses = [...porCnpj.get(e.cnpj)!.entries()].sort(([a], [b]) => a.localeCompare(b));
    const [dataRef, ultimo] = meses[meses.length - 1];
    const cad = isinPorCnpj.get(e.cnpj);
    vps.push({
      ticker,
      cnpj: e.cnpj,
      nome: e.nome,
      vpPorCota: ultimo.vp,
      dataRef,
      patrimonio: ultimo.pl,
      cotistas: ultimo.cotistas,
      historicoVP: meses.map(([mes, m]) => ({ mes, vp: m.vp })),
      segmento: cad?.segmento ?? "",
      composicao: composicaoPorCnpj.get(e.cnpj)?.c ?? null,
      inicio: cad?.inicio || null,
      gestao: cad?.gestao || null,
      administrador: cad?.administrador || null,
      taxaAdmAno: taxaAnual(meses.map(([, m]) => m.taxaAdm)),
      divida: composicaoPorCnpj.get(e.cnpj)?.d ?? null,
    });
    for (const [i, [data, m]] of meses.entries()) {
      if (m.dy === null || !Number.isFinite(m.dy)) continue;
      // DY zero no informe mais recente costuma ser envio antes do fechamento do mês: ainda não é dado
      if (i === meses.length - 1 && m.dy === 0) continue;
      // DY negativo aparece em ajustes contábeis: não é provento pago
      proventos.push({ ticker, mes: `${data.slice(0, 7)}-01`, porCota: Math.max(m.dy, 0) * m.vp });
    }
  }
  return { vps, proventos };
}

/** Taxa de administração anual (% do patrimônio) a partir dos percentuais mensais dos últimos 12 informes. */
function taxaAnual(mensais: (number | null)[]): number | null {
  const ultimos = mensais.slice(-12).filter((v): v is number => v !== null);
  if (ultimos.length < 3) return null;
  const media = ultimos.reduce((s, v) => s + v, 0) / ultimos.length;
  return Math.round(media * 12 * 100 * 100) / 100;
}

/**
 * VP por cota de cerca de 12 meses antes do último informe (aceita de 11 a 13 meses).
 * Serve para ver se o fundo preserva o patrimônio ou se o VP está encolhendo.
 */
export function vpHa12Meses(f: Pick<VPFundo, "dataRef" | "historicoVP">): number | null {
  const ref = new Date(`${f.dataRef}T12:00:00Z`);
  const alvo = (m: number) => {
    const d = new Date(ref);
    d.setUTCMonth(d.getUTCMonth() - m);
    return d.toISOString().slice(0, 7);
  };
  for (const m of [12, 13, 11]) {
    const achado = f.historicoVP.find((h) => h.mes.slice(0, 7) === alvo(m));
    if (achado && achado.vp > 0) return achado.vp;
  }
  return null;
}

/** Atalho para quem só precisa do VP. */
export function extrairVP(geral: Record<string, string>[], complemento: Record<string, string>[]): VPFundo[] {
  return extrairInforme(geral, complemento).vps;
}

/** Baixa o zip do ano e devolve VP e proventos por ticker. */
export async function baixarInformeCVM(ano = new Date().getFullYear()): Promise<InformeCVM> {
  const url = `https://dados.cvm.gov.br/dados/FII/DOC/INF_MENSAL/DADOS/inf_mensal_fii_${ano}.zip`;
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CVM respondeu HTTP ${res.status} para ${ano}`);
  const arquivos = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const latin1 = new TextDecoder("latin1");
  const achar = (parte: string) => {
    const nome = Object.keys(arquivos).find((n) => n.toLowerCase().includes(parte));
    if (!nome) throw new Error(`Arquivo "${parte}" não encontrado no zip da CVM`);
    return lerCsv(latin1.decode(arquivos[nome]));
  };
  return extrairInforme(achar("_geral_"), achar("_complemento_"), achar("_ativo_passivo_"));
}

/** Junta dois anos de informes, ficando com o VP mais novo de cada fundo e o histórico de VP dos dois anos. */
export function juntarInformes(a: InformeCVM, b: InformeCVM): InformeCVM {
  const vps = new Map(a.vps.map((v) => [v.ticker, v]));
  for (const v of b.vps) {
    const atual = vps.get(v.ticker);
    const historico = new Map([...(atual?.historicoVP ?? []), ...v.historicoVP].map((h) => [h.mes, h]));
    const historicoVP = [...historico.values()].sort((x, y) => x.mes.localeCompare(y.mes));
    if (!atual || v.dataRef > atual.dataRef) vps.set(v.ticker, { ...v, historicoVP });
    else vps.set(v.ticker, { ...atual, historicoVP });
  }
  const prov = new Map(a.proventos.map((p) => [`${p.ticker}|${p.mes}`, p]));
  for (const p of b.proventos) prov.set(`${p.ticker}|${p.mes}`, p);
  return { vps: [...vps.values()], proventos: [...prov.values()] };
}
