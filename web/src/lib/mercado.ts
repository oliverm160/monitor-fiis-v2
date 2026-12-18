// Monta o arquivo de dados de mercado (public/dados/mercado.json) que o site lê.
// É gerado pelo GitHub Actions a cada publicação: não há banco de dados nem servidor.
import { vpHa12Meses, type InformeCVM } from "./cvm";
import { classificarSetor } from "./setores";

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
  proventos: [string, number][]; // [mês AAAA-MM-01, R$ por cota], estimados pelo informe da CVM
  historicoVP: [string, number][]; // [mês, VP por cota] dos últimos 13 informes
  cnpj: string | null;
  inicio: string | null;
  gestao: string | null;
  administrador: string | null;
  taxaAdm: number | null; // % ao ano
  composicao: { papel: number; imoveis: number; fundos: number } | null; // % de cada tipo de ativo
};

export type Mercado = { geradoEm: string; fundos: FundoMercado[] };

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

/** Cruza as cotações da bolsa com o informe da CVM. Entram só fundos negociados em bolsa. */
export function montarMercado(informe: InformeCVM, cotacoes: CotacaoBolsa[], agora = new Date()): Mercado {
  const cvm = new Map(informe.vps.map((v) => [v.ticker, v]));
  const corte = new Date(agora);
  corte.setMonth(corte.getMonth() - 15);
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
      proventos: (proventos.get(c.ticker) ?? []).sort(([a], [b]) => a.localeCompare(b)),
      historicoVP: (v?.historicoVP ?? []).slice(-13).map((h): [string, number] => [h.mes, arred(h.vp, 4)]),
      cnpj: v?.cnpj ?? null,
      inicio: v?.inicio ?? null,
      gestao: v?.gestao ?? null,
      administrador: v?.administrador ?? null,
      taxaAdm: v?.taxaAdmAno ?? null,
      composicao: percentuais(v?.composicao ?? null),
    };
  });
  return { geradoEm: agora.toISOString(), fundos: fundos.sort((a, b) => a.ticker.localeCompare(b.ticker)) };
}
