// Monta o arquivo de dados de mercado (public/dados/mercado.json) que o site lê.
// É gerado pelo GitHub Actions a cada publicação: não há banco de dados nem servidor.
import { vpHa12Meses, type Divida, type InformeCVM } from "./cvm";
import type { Imoveis } from "./imoveis";
import { classificarSetor } from "./setores";

const pct1 = (v: number, base: number) => Math.round((v / base) * 1000) / 10;
function pctDivida(d: Divida, pl: number) {
  return { pct: pct1(d.total, pl), aquisicao: pct1(d.aquisicao, pl), cri: pct1(d.cri, pl) };
}

export type FundoMercado = {
  ticker: string;
  nome: string;
  setor: string;
  setorEstimado: boolean;
  preco: number; // fechamento do último pregão
  volume: number | null; // R$ negociados no último pregão
  vp: number | null; // valor patrimonial por cota (CVM)
  vpData: string | null; // mês do informe (AAAA-MM-DD)
  vp12m: number | null; // VP por cota 12 meses antes
  patrimonio: number | null; // patrimônio líquido (R$)
  cotistas: number | null;
  // Proventos por cota. Oficiais: [data ex AAAA-MM-DD, valor anunciado]. CVM: [mês AAAA-MM-01, estimativa pelo informe]
  proventos: [string, number][];
  fonteProventos: "oficial" | "cvm" | null;
  proventosAte: string | null; // dados oficiais: dia em que foram consultados (fim da janela de 12 meses)
  historicoVP: [string, number][]; // [mês, VP por cota] dos últimos 13 informes
  historicoPreco: [string, number][]; // [AAAA-MM, fechamento do mês] dos últimos 2 anos (Yahoo)
  cnpj: string | null;
  inicio: string | null;
  gestao: string | null;
  administrador: string | null;
  taxaAdm: number | null; // % ao ano
  composicao: { papel: number; imoveis: number; fundos: number } | null; // % de cada tipo de ativo
  imoveis: Imoveis | null; // vacância e inadimplência (informe trimestral da CVM)
  divida: { pct: number; aquisicao: number; cri: number } | null; // obrigações em % do patrimônio
};

/** Índices para comparação: IFIX (fechamento mensal do XFIX11, que reinveste os proventos) e CDI (% no mês). */
export type Indices = { ifix: [string, number][]; cdi: [string, number][] };

export type Mercado = { geradoEm: string; fundos: FundoMercado[]; indices?: Indices };

export type CotacaoBolsa = { ticker: string; nome: string; preco: number; volume: number | null; tipo: string };

type ListaBrapi = { stocks?: Array<{ stock?: string; name?: string; close?: number | null; volume?: number | null; subType?: string | null }> };

/** Lê a lista de cotações da brapi.dev (/api/quote/list?type=fund), que não exige chave. Fica só com FIIs e Fiagros. */
export function interpretarListaBrapi(json: ListaBrapi): CotacaoBolsa[] {
  return (json.stocks ?? []).flatMap((s) => {
    const ticker = (s.stock ?? "").toUpperCase();
    const tipo = s.subType ?? "";
    if (!/^[A-Z]{4}11$/.test(ticker) || (tipo !== "fii" && tipo !== "fi-agro")) return [];
    if (typeof s.close !== "number" || !(s.close > 0)) return [];
    const volume = typeof s.volume === "number" && s.volume > 0 ? Math.round(s.volume * s.close) : null;
    return [{ ticker, nome: s.name ?? ticker, preco: s.close, volume, tipo }];
  });
}

const arred = (v: number, casas: number) => Math.round(v * 10 ** casas) / 10 ** casas;

function percentuais(c: { papel: number; imoveis: number; fundos: number } | null) {
  const total = c ? c.papel + c.imoveis + c.fundos : 0;
  if (!c || total <= 0) return null;
  return { papel: Math.round((c.papel / total) * 100), imoveis: Math.round((c.imoveis / total) * 100), fundos: Math.round((c.fundos / total) * 100) };
}

/**
 * Proventos que somam mais de 40% do preço em 12 meses não são de FII normal: quase sempre o Yahoo
 * guardou valores de antes de um desdobramento ou grupamento de cotas. Nesse caso, fica a estimativa da CVM.
 */
export function oficialConfiavel(lista: [string, number][], preco: number, agora: Date): boolean {
  const inicio = new Date(agora);
  inicio.setFullYear(inicio.getFullYear() - 1);
  const desde = inicio.toISOString().slice(0, 10);
  const soma = lista.filter(([d]) => d >= desde).reduce((s, [, v]) => s + v, 0);
  return preco > 0 && soma / preco <= 0.4;
}

/** Cruza as cotações da bolsa com o informe da CVM. Entram só fundos negociados em bolsa. */
export function montarMercado(
  informe: InformeCVM,
  cotacoes: CotacaoBolsa[],
  agora = new Date(),
  oficiais: Map<string, [string, number][]> = new Map(),
  precos: Map<string, [string, number][]> = new Map(),
  indices?: Indices,
  imoveis: Map<string, Imoveis> = new Map(),
): Mercado {
  const cvm = new Map(informe.vps.map((v) => [v.ticker, v]));
  const corte = new Date(agora);
  corte.setMonth(corte.getMonth() - 25); // 2 anos: a declaração do IR precisa do ano anterior inteiro
  const desde = corte.toISOString().slice(0, 7);
  const proventos = new Map<string, [string, number][]>();
  for (const p of informe.proventos) {
    if (p.mes.slice(0, 7) < desde) continue;
    const lista = proventos.get(p.ticker) ?? [];
    lista.push([p.mes, arred(p.porCota, 6)]);
    proventos.set(p.ticker, lista);
  }

  const fundos = cotacoes.map((c): FundoMercado => {
    const v = cvm.get(c.ticker);
    const { setor, estimado } = classificarSetor(c.ticker, v?.segmento ?? "", v?.composicao ?? null, c.tipo);
    const antigo = v ? vpHa12Meses(v) : null;
    const estimados = (proventos.get(c.ticker) ?? []).sort(([a], [b]) => a.localeCompare(b));
    const oficial = (oficiais.get(c.ticker) ?? []).filter(([d]) => d.slice(0, 7) >= desde);
    const fonte = oficial.length && oficialConfiavel(oficial, c.preco, agora) ? "oficial" : estimados.length ? "cvm" : null;
    return {
      ticker: c.ticker,
      nome: v?.nome || c.nome,
      setor,
      setorEstimado: estimado,
      preco: c.preco,
      volume: c.volume,
      vp: v ? arred(v.vpPorCota, 4) : null,
      vpData: v?.dataRef ?? null,
      vp12m: antigo === null ? null : arred(antigo, 4),
      patrimonio: v && v.patrimonio > 0 ? Math.round(v.patrimonio) : null,
      cotistas: v?.cotistas ?? null,
      proventos: fonte === "oficial" ? oficial : estimados,
      fonteProventos: fonte,
      proventosAte: fonte === "oficial" ? agora.toISOString().slice(0, 10) : null,
      historicoVP: (v?.historicoVP ?? []).slice(-13).map((h): [string, number] => [h.mes, arred(h.vp, 4)]),
      historicoPreco: (precos.get(c.ticker) ?? []).filter(([m]) => m >= desde),
      cnpj: v?.cnpj ?? null,
      inicio: v?.inicio ?? null,
      gestao: v?.gestao ?? null,
      administrador: v?.administrador ?? null,
      taxaAdm: v?.taxaAdmAno ?? null,
      composicao: percentuais(v?.composicao ?? null),
      imoveis: (v && imoveis.get(v.cnpj)) || null,
      divida: v?.divida && v.patrimonio > 0 ? pctDivida(v.divida, v.patrimonio) : null,
    };
  });
  return { geradoEm: agora.toISOString(), fundos: fundos.sort((a, b) => a.ticker.localeCompare(b.ticker)), ...(indices ? { indices } : {}) };
}
