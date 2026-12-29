// Balanços das empresas abertas, dos dados abertos da CVM (sem chave):
// - FCA: código de negociação (PETR4...) de cada CNPJ e o setor;
// - ITR (trimestral) e DFP (anual): lucro, patrimônio líquido, empréstimos, caixa e quantidade de ações.
// Usado só pelo gerador de dados (scripts/gerar-bolsa.mts). Funções puras testadas em empresas.test.ts.
import { unzipSync } from "fflate";

export type Linha = Record<string, string>;

/** Lê um CSV da CVM (";" e aspas), ficando só com as linhas cujo 1º campo (CNPJ) está no conjunto. */
export function lerCsvCnpj(texto: string, cnpjs?: Set<string>): Linha[] {
  const linhas = texto.split(/\r?\n/);
  const cab = dividir(linhas[0] ?? "");
  const saida: Linha[] = [];
  for (let i = 1; i < linhas.length; i++) {
    const l = linhas[i];
    if (!l) continue;
    if (cnpjs && !cnpjs.has(l.slice(0, l.indexOf(";")).replace(/"/g, ""))) continue;
    const v = dividir(l);
    const o: Linha = {};
    cab.forEach((c, j) => (o[c] = v[j] ?? ""));
    saida.push(o);
  }
  return saida;
}

function dividir(linha: string): string[] {
  const out: string[] = [];
  let atual = "";
  let aspas = false;
  for (const ch of linha) {
    if (ch === '"') aspas = !aspas;
    else if (ch === ";" && !aspas) {
      out.push(atual.trim());
      atual = "";
    } else atual += ch;
  }
  out.push(atual.trim());
  return out;
}

// ---------- Códigos de negociação ----------

export type Papel = { ticker: string; cnpj: string; empresa: string; acoesPorPapel: number; setor: string };

/** "1 ON / 2 PN" -> 3 ações por unit. Ação comum ou preferencial -> 1. */
export function acoesNaUnit(composicao: string): number {
  const n = [...composicao.matchAll(/(\d+)\s*(?:ON|PN|[A-Z]{4}\d{1,2})\b/gi)].reduce((s, m) => s + Number(m[1]), 0);
  return n > 0 ? n : 1;
}

/** FCA "valor_mobiliario" + "geral" -> papel negociado em bolsa por ticker. */
export function mapaPapeis(valores: Linha[], geral: Linha[]): Map<string, Papel> {
  const setor = new Map(geral.map((g) => [g.CNPJ_Companhia, g.Setor_Atividade ?? ""]));
  const mapa = new Map<string, Papel & { data: string }>();
  for (const v of valores) {
    const ticker = (v.Codigo_Negociacao ?? "").toUpperCase().trim();
    if (!/^[A-Z]{4}\d{1,2}$/.test(ticker) || v.Mercado !== "Bolsa" || v.Data_Fim_Negociacao) continue;
    const atual = mapa.get(ticker);
    if (atual && atual.data > v.Data_Referencia) continue;
    mapa.set(ticker, {
      ticker,
      cnpj: v.CNPJ_Companhia,
      empresa: v.Nome_Empresarial,
      acoesPorPapel: /unit/i.test(v.Valor_Mobiliario ?? "") ? acoesNaUnit(v.Composicao_BDR_Unit ?? "") : 1,
      setor: setor.get(v.CNPJ_Companhia) ?? "",
      data: v.Data_Referencia,
    });
  }
  return new Map([...mapa].map(([t, { data: _d, ...p }]) => (void _d, [t, p])));
}

/**
 * Papel de um código. Se o FCA não listar o código (ex.: só a unit KLBN11 aparece, não a KLBN4),
 * usa outro código da mesma empresa (mesmas 4 letras), contando 1 ação por papel.
 */
export function papelDe(papeis: Map<string, Papel>, ticker: string): Papel | undefined {
  const direto = papeis.get(ticker);
  if (direto) return direto;
  const raiz = ticker.slice(0, 4);
  for (const p of papeis.values()) if (p.ticker.startsWith(raiz) && /^[A-Z]{4}\d{1,2}$/.test(p.ticker)) return { ...p, ticker, acoesPorPapel: 1 };
  return undefined;
}

// ---------- Demonstrações ----------

/** Linhas de um documento (ITR ou DFP) já filtradas por CNPJ, separadas por tipo. */
export type Demonstracoes = { dre: Linha[]; bpa: Linha[]; bpp: Linha[]; capital: Linha[]; dfc?: Linha[] };

/** Números de uma empresa em uma data de referência. Valores em R$. */
export type Balanco = {
  data: string; // DT_REFER (fim do trimestre ou do ano)
  anual: boolean; // DFP
  lucroAno: number | null; // lucro acumulado no ano até a data (controladores)
  lucroAnoAnterior: number | null; // mesmo período do ano anterior
  pl: number | null; // patrimônio líquido
  divida: number | null; // empréstimos e financiamentos (curto + longo prazo)
  caixa: number | null; // caixa + aplicações financeiras
  financeira: boolean; // banco/seguradora: balanço sem "empréstimos e financiamentos"
  acoes: number | null; // ações em circulação (total - tesouraria)
  dividendosAno: number | null; // dividendos + JCP pagos aos acionistas no ano até a data (fluxo de caixa)
  dividendosAnoAnterior: number | null; // mesmo período do ano anterior
};

const escala = (l: Linha) => (/mil/i.test(l.ESCALA_MOEDA ?? "") ? 1000 : 1);
const valor = (l: Linha) => Number(l.VL_CONTA) * escala(l);
const nivel = (cd: string) => cd.split(".").length - 1;

/** Linhas de lucro líquido do período (conta de nível 1 da DRE) e as da parte dos controladores. */
function lucroDe(dre: Linha[]): { total: Linha[]; controladores: Linha[] } {
  const ehLucro = (ds: string) => /lucro|prejuízo|preju[ií]zo/i.test(ds) && /per[ií]odo|exerc[ií]cio/i.test(ds) && !/antes|por a[cç][aã]o|continuad|descontinuad/i.test(ds);
  const contas = new Set(dre.filter((l) => nivel(l.CD_CONTA) === 1 && ehLucro(l.DS_CONTA)).map((l) => l.CD_CONTA));
  if (!contas.size) return { total: [], controladores: [] };
  const conta = [...contas].sort().at(-1)!; // a última conta de lucro da DRE é o lucro líquido
  const controladores = dre.filter((l) => l.CD_CONTA.startsWith(`${conta}.`) && nivel(l.CD_CONTA) === 2 && /controlador/i.test(l.DS_CONTA) && !/n[aã]o controlador/i.test(l.DS_CONTA));
  return { total: dre.filter((l) => l.CD_CONTA === conta), controladores };
}

/** Resume as demonstrações de uma empresa (já só dela) em um Balanço por data de referência. */
export function resumirBalanco(d: Demonstracoes, anual: boolean): Balanco | null {
  const datas = [...new Set([...d.dre, ...d.bpp].map((l) => l.DT_REFER))].sort();
  const data = datas.at(-1);
  if (!data) return null;
  const ultimaVersao = (ls: Linha[]) => {
    const doDia = ls.filter((l) => l.DT_REFER === data);
    const v = Math.max(...doDia.map((l) => Number(l.VERSAO) || 1));
    return doDia.filter((l) => (Number(l.VERSAO) || 1) === v);
  };
  const dre = ultimaVersao(d.dre);
  const bpp = ultimaVersao(d.bpp).filter((l) => l.ORDEM_EXERC === "ÚLTIMO");
  const bpa = ultimaVersao(d.bpa).filter((l) => l.ORDEM_EXERC === "ÚLTIMO");
  const ano = data.slice(0, 4);
  const doAno = (ordem: string, anoIni: string) => (l: Linha) => l.ORDEM_EXERC === ordem && (l.DT_INI_EXERC ?? "").startsWith(`${anoIni}-01-01`);

  // Dividendos e JCP pagos (fluxo de caixa, atividades de financiamento), sem os pagos a sócios minoritários de controladas
  const dfc = ultimaVersao(d.dfc ?? []);
  const ehDividendo = (l: Linha) =>
    l.CD_CONTA.startsWith("6.03.") && /dividend|juros sobre (o )?capital|jcp/i.test(l.DS_CONTA) && !/n[aã]o.controlador|minorit|recebid/i.test(l.DS_CONTA);
  const divs = dfc.filter(ehDividendo);
  const pagos = (ordem: string, anoIni: string) => {
    // Só as contas mais altas: se a conta-mãe já é de dividendos, as filhas não somam de novo
    const ls = divs.filter(doAno(ordem, anoIni)).filter((l, _, todas) => !todas.some((m) => l.CD_CONTA.startsWith(`${m.CD_CONTA}.`)));
    return ls.length ? Math.abs(ls.reduce((s, l) => s + valor(l), 0)) : null;
  };

  // Lucro acumulado no ano (no ITR a DRE traz o trimestre e o acumulado: fica o que começa em 1º de janeiro)
  const lucros = lucroDe(dre);
  const acumulado = (ordem: string, anoIni: string) => {
    const doPeriodo = (ls: Linha[]) => ls.filter((l) => l.ORDEM_EXERC === ordem && (l.DT_INI_EXERC ?? "").startsWith(`${anoIni}-01-01`));
    const soma = (ls: Linha[]) => (ls.length ? ls.reduce((s, l) => s + valor(l), 0) : null);
    const total = soma(doPeriodo(lucros.total));
    const ctrl = soma(doPeriodo(lucros.controladores));
    // Algumas empresas deixam a linha dos controladores zerada: aí vale o lucro total
    return ctrl !== null && (ctrl !== 0 || !total) ? ctrl : total;
  };
  // Lucro básico por ação do ano (R$, sem a escala "MIL"), para conferir a quantidade de ações
  const lpa = dre.find(
    (l) => /^3\.99\.01\.\d+$/.test(l.CD_CONTA) && l.ORDEM_EXERC === "ÚLTIMO" && (l.DT_INI_EXERC ?? "").startsWith(`${ano}-01-01`) && Number(l.VL_CONTA) !== 0,
  );

  const pl = bpp.find((l) => nivel(l.CD_CONTA) === 1 && /^patrim[oô]nio l[ií]quido/i.test(l.DS_CONTA));
  const emprestimos = bpp.filter((l) => nivel(l.CD_CONTA) === 2 && /^empr[eé]stimos e financiamentos/i.test(l.DS_CONTA));
  const caixa = bpa.filter((l) => /^1\.01\.0[12]$/.test(l.CD_CONTA) && /caixa|aplica/i.test(l.DS_CONTA));
  const financeira = !!pl && pl.CD_CONTA !== "2.03";

  const cap = d.capital.filter((l) => l.DT_REFER === data);
  const c = cap.at(-1);
  let acoes = c ? Number(c.QT_ACAO_TOTAL_CAP_INTEGR) - (Number(c.QT_ACAO_TOTAL_TESOURO) || 0) : NaN;
  // Há empresas que informam a quantidade em milhares: lucro / lucro por ação mostra a escala certa
  const lucroAno = acumulado("ÚLTIMO", ano);
  if (acoes > 0 && lpa && lucroAno) {
    const estimada = Math.abs(lucroAno / Number(lpa.VL_CONTA));
    if (Math.abs(Math.log10(estimada / (acoes * 1000))) < Math.abs(Math.log10(estimada / acoes))) acoes *= 1000;
  }

  return {
    data,
    anual,
    lucroAno,
    lucroAnoAnterior: acumulado("PENÚLTIMO", String(Number(ano) - 1)),
    pl: pl ? valor(pl) : null,
    divida: financeira ? null : emprestimos.reduce((s, l) => s + valor(l), 0),
    caixa: financeira ? null : caixa.reduce((s, l) => s + valor(l), 0),
    financeira,
    acoes: acoes > 0 ? acoes : null,
    dividendosAno: pagos("ÚLTIMO", ano),
    dividendosAnoAnterior: pagos("PENÚLTIMO", String(Number(ano) - 1)),
  };
}

/** Fundamentos de uma empresa, prontos para cruzar com o preço. */
export type Fundamentos = {
  dataRef: string;
  lucro12m: number | null; // últimos 12 meses (controladores), R$
  lucrosAnuais: [string, number][]; // [ano, lucro] dos anos fechados
  pl: number | null;
  dividaLiquida: number | null; // empréstimos - caixa (null para bancos e seguradoras)
  financeira: boolean;
  acoes: number | null;
  dividendos12m: number | null; // dividendos + JCP pagos nos últimos 12 meses (fluxo de caixa), R$
  dividendosAnuais: [string, number][];
};

/** Valor dos últimos 12 meses: acumulado no ano + ano anterior inteiro - mesmo período do ano anterior. */
function ultimos12(ultimo: Balanco, anuais: Map<string, number>, ano: number | null, anoAnterior: number | null): number | null {
  if (ultimo.anual) return ano;
  const cheio = anuais.get(String(Number(ultimo.data.slice(0, 4)) - 1));
  return ano !== null && anoAnterior !== null && cheio !== undefined ? ano + cheio - anoAnterior : null;
}

function porAno(ordenados: Balanco[], atual: (b: Balanco) => number | null, anterior: (b: Balanco) => number | null) {
  const m = new Map<string, number>();
  for (const b of ordenados) {
    if (!b.anual) continue;
    const a = Number(b.data.slice(0, 4));
    if (atual(b) !== null) m.set(String(a), atual(b)!);
    if (anterior(b) !== null && !m.has(String(a - 1))) m.set(String(a - 1), anterior(b)!);
  }
  return m;
}

/**
 * Junta os balanços de uma empresa (ITRs e DFPs de anos diferentes) em lucro dos últimos 12 meses:
 * acumulado no ano + lucro do ano anterior inteiro - acumulado do mesmo período no ano anterior.
 */
export function fundamentos(balancos: Balanco[]): Fundamentos | null {
  const ordenados = [...balancos].sort((a, b) => a.data.localeCompare(b.data) || Number(a.anual) - Number(b.anual));
  const ultimo = ordenados.at(-1);
  if (!ultimo) return null;
  const anuais = porAno(ordenados, (b) => b.lucroAno, (b) => b.lucroAnoAnterior);
  const lucro12m = ultimos12(ultimo, anuais, ultimo.lucroAno, ultimo.lucroAnoAnterior);
  const divAnuais = porAno(ordenados, (b) => b.dividendosAno ?? null, (b) => b.dividendosAnoAnterior ?? null);
  const acoes = ultimo.acoes ?? [...ordenados].reverse().find((b) => b.acoes)?.acoes ?? null;
  return {
    dataRef: ultimo.data,
    lucro12m,
    lucrosAnuais: [...anuais].sort(([a], [b]) => a.localeCompare(b)),
    pl: ultimo.pl,
    dividaLiquida: ultimo.divida === null || ultimo.caixa === null ? null : ultimo.divida - ultimo.caixa,
    financeira: ultimo.financeira,
    acoes,
    dividendos12m: ultimos12(ultimo, divAnuais, ultimo.dividendosAno ?? null, ultimo.dividendosAnoAnterior ?? null),
    dividendosAnuais: [...divAnuais].sort(([a], [b]) => a.localeCompare(b)),
  };
}

// ---------- Download ----------

const CVM = "https://dados.cvm.gov.br/dados/CIA_ABERTA/DOC";
const latin1 = new TextDecoder("latin1");

async function baixarZip(url: string, partes: string[]): Promise<Record<string, string>> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`CVM respondeu HTTP ${res.status} para ${url.split("/").pop()}`);
  const buf = new Uint8Array(await res.arrayBuffer());
  const arquivos = unzipSync(buf, { filter: (f) => partes.some((p) => f.name.toLowerCase().includes(p)) });
  const saida: Record<string, string> = {};
  for (const p of partes) {
    const nome = Object.keys(arquivos).find((n) => n.toLowerCase().includes(p));
    if (nome) saida[p] = latin1.decode(arquivos[nome]);
  }
  return saida;
}

export async function baixarPapeis(ano: number): Promise<Map<string, Papel>> {
  const z = await baixarZip(`${CVM}/FCA/DADOS/fca_cia_aberta_${ano}.zip`, ["_valor_mobiliario_", "_geral_"]);
  if (!z._valor_mobiliario_) throw new Error(`FCA ${ano} sem o arquivo de valores mobiliários`);
  return mapaPapeis(lerCsvCnpj(z._valor_mobiliario_), lerCsvCnpj(z._geral_ ?? ""));
}

/** Baixa um ITR ou DFP e devolve um Balanço por CNPJ (consolidado; individual se a empresa não consolida). */
export async function baixarBalancos(tipo: "itr" | "dfp", ano: number, cnpjs: Set<string>): Promise<Map<string, Balanco>> {
  const partes = ["_dre_con_", "_dre_ind_", "_bpa_con_", "_bpa_ind_", "_bpp_con_", "_bpp_ind_", "_composicao_capital_", "_dfc_mi_con_", "_dfc_mi_ind_", "_dfc_md_con_", "_dfc_md_ind_"];
  const z = await baixarZip(`${CVM}/${tipo.toUpperCase()}/DADOS/${tipo}_cia_aberta_${ano}.zip`, partes);
  const ler = (p: string) => lerCsvCnpj(z[p] ?? "", cnpjs);
  const grupo = (ls: Linha[]) => {
    const m = new Map<string, Linha[]>();
    for (const l of ls) m.set(l.CNPJ_CIA, [...(m.get(l.CNPJ_CIA) ?? []), l]);
    return m;
  };
  const [dreC, dreI, bpaC, bpaI, bppC, bppI, cap, miC, miI, mdC, mdI] = partes.map((p) => grupo(ler(p)));
  const saida = new Map<string, Balanco>();
  for (const cnpj of cnpjs) {
    const con = (dreC.get(cnpj)?.length ?? 0) > 0;
    const d: Demonstracoes = {
      dre: (con ? dreC : dreI).get(cnpj) ?? [],
      bpa: (con ? bpaC : bpaI).get(cnpj) ?? [],
      bpp: (con ? bppC : bppI).get(cnpj) ?? [],
      capital: cap.get(cnpj) ?? [],
      dfc: [...((con ? miC : miI).get(cnpj) ?? []), ...((con ? mdC : mdI).get(cnpj) ?? [])],
    };
    const b = resumirBalanco(d, tipo === "dfp");
    if (b) saida.set(cnpj, b);
  }
  return saida;
}
