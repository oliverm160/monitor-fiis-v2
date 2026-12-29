// Ações e ETFs: tipos do arquivo public/dados/bolsa.json e como ele é montado.
// Preços e dividendos: Yahoo Finance (5 anos). Balanços das ações: CVM (empresas.ts).
import { papelDe, type Fundamentos, type Papel } from "./empresas";

export type CategoriaEtf = "Ações Brasil" | "Dividendos" | "Exterior" | "Renda fixa" | "Cripto" | "Ouro" | "Imobiliário" | "Outros";

export type AtivoBolsa = {
  ticker: string;
  nome: string;
  tipo: "acao" | "etf";
  setor: string; // ações: setor da CVM; ETFs: categoria
  preco: number;
  volume: number | null; // R$ negociados no último pregão
  precos: [string, number][]; // [AAAA-MM, fechamento] dos últimos 5 anos
  dividendos: [string, number][]; // [data ex, R$ por ação] (dividendos + JCP, brutos)
  balanco: (Fundamentos & { acoesPorPapel: number; empresa: string }) | null;
};

export type Bolsa = { geradoEm: string; acoes: AtivoBolsa[]; etfs: AtivoBolsa[] };

export type ItemLista = { stock?: string; name?: string; close?: number | null; volume?: number | null; subType?: string | null };

/** Escolhe da lista da brapi as ações e os ETFs mais negociados (em R$). */
export function escolherAtivos(acoes: ItemLista[], fundos: ItemLista[], nAcoes = 100, nEtfs = 40) {
  const comVolume = (l: ItemLista[], ok: (i: ItemLista) => boolean) =>
    l
      .filter((i) => ok(i) && typeof i.close === "number" && i.close >= 1 && typeof i.volume === "number" && i.volume > 0)
      .map((i) => ({ ticker: (i.stock ?? "").toUpperCase(), nome: i.name ?? "", preco: i.close!, volume: Math.round(i.volume! * i.close!) }))
      .sort((a, b) => b.volume - a.volume);
  return {
    acoes: comVolume(acoes, (i) => /^[A-Z]{4}(3|4|5|6|11)$/.test(i.stock ?? "") && (i.subType === "stock" || i.subType === "unit")).slice(0, nAcoes),
    etfs: comVolume(fundos, (i) => i.subType === "etf" && /^[A-Z0-9]{4}11$/.test(i.stock ?? "")).slice(0, nEtfs),
  };
}

const CATEGORIAS: Record<string, CategoriaEtf> = {
  BOVA11: "Ações Brasil", BOVV11: "Ações Brasil", BOVX11: "Ações Brasil", BOVB11: "Ações Brasil", SMAL11: "Ações Brasil", BRAX11: "Ações Brasil", PIBB11: "Ações Brasil",
  XBOV11: "Ações Brasil", ECOO11: "Ações Brasil", GOVE11: "Ações Brasil", SMAC11: "Ações Brasil",
  DIVO11: "Dividendos", NDIV11: "Dividendos", DIVD11: "Dividendos", YDIV11: "Dividendos",
  IVVB11: "Exterior", SPXI11: "Exterior", SPXB11: "Exterior", NASD11: "Exterior", ACWI11: "Exterior", WRLD11: "Exterior", EURP11: "Exterior", XINA11: "Exterior",
  BNDX11: "Renda fixa", IMAB11: "Renda fixa", B5P211: "Renda fixa", IRFM11: "Renda fixa", FIXA11: "Renda fixa", LFTS11: "Renda fixa", IB5M11: "Renda fixa", B5MB11: "Renda fixa",
  IMBB11: "Renda fixa", DEBB11: "Renda fixa", LFTB11: "Renda fixa", CDIB11: "Renda fixa", GPOS11: "Renda fixa", POSB11: "Renda fixa", LTBX11: "Renda fixa",
  LFIX11: "Renda fixa", GPCA11: "Renda fixa", IDKA11: "Renda fixa", LFTX11: "Renda fixa", NLFA11: "Renda fixa", USDB11: "Renda fixa",
  EWBZ11: "Ações Brasil", FIND11: "Ações Brasil", LVOL11: "Ações Brasil", HIGH11: "Ações Brasil", NSDV11: "Dividendos",
  MUND11: "Exterior", TECK11: "Exterior", CHIP11: "Exterior", TUDO11: "Exterior", URET11: "Exterior",
  AUPO11: "Outros", AUVP11: "Outros", SPYI11: "Outros", SPXR11: "Outros", REAL11: "Outros",
  HASH11: "Cripto", BITH11: "Cripto", QBTC11: "Cripto", ETHE11: "Cripto", QETH11: "Cripto", BITI11: "Cripto", NASD12: "Exterior",
  GOLD11: "Ouro", XFIX11: "Imobiliário",
};

/** Categoria do ETF pela lista conhecida ou, se não estiver nela, pelo nome. */
export function categoriaEtf(ticker: string, nome: string): CategoriaEtf {
  if (CATEGORIAS[ticker]) return CATEGORIAS[ticker];
  const n = nome.toUpperCase();
  if (/BTC|BIT|CRIP|ETH|SOL|HASH|XRP/.test(n)) return "Cripto";
  if (/GOLD|OURO/.test(n)) return "Ouro";
  if (/IMA|IRF|IDKA|TESOURO|LFT|NTN|DEBENT|RF |RENDA FIXA|IB5|B5|SELIC|CDI|CASH|IPCA|PRE /.test(n)) return "Renda fixa";
  if (/S&P|SP500|SPX|NASDAQ|NASD|MSCI|ACWI|EUA|USA|EUROPA|CHINA|WORLD|GLOBAL|US /.test(n)) return "Exterior";
  if (/IFIX|IMOB/.test(n)) return "Imobiliário";
  if (/DIV/.test(n)) return "Dividendos";
  if (/IBOV|BOVA|SMLL|SMAL|IBRX|BRASIL/.test(n)) return "Ações Brasil";
  return "Outros"; // não dá para saber pelo nome: melhor não chutar
}

const arred = (v: number, c: number) => Math.round(v * 10 ** c) / 10 ** c;

/**
 * Histórico de preços confiável: o Yahoo às vezes não ajusta desdobramentos (o preço cai 8 vezes de um mês para
 * o outro) ou repete o mesmo fechamento por meses (dado parado). Fica só o trecho depois do último problema.
 */
export function limparPrecos(precos: [string, number][]): [string, number][] {
  let inicio = 0;
  let parado = 1; // meses seguidos com o mesmo fechamento
  for (let i = 1; i < precos.length; i++) {
    const r = precos[i][1] / precos[i - 1][1];
    if (r === 1) {
      parado++;
      continue;
    }
    if (parado >= 3 || !(r > 0.5 && r < 2)) inicio = i; // volta a mexer depois de parado, ou salto
    parado = 1;
  }
  return precos.slice(inicio);
}

/**
 * Confere a quantidade de ações com o preço: há empresas que a informam em milhares na CVM, o que deixa o
 * P/VP 1.000 vezes menor. P/VP abaixo de 0,02 é impossível na prática: multiplica por mil. Se ainda ficar
 * abaixo de 0,1 (ações agrupadas depois do balanço, por exemplo), a quantidade não é confiável e sai.
 */
export function conferirAcoes(f: Fundamentos, preco: number, acoesPorPapel: number): Fundamentos {
  if (!f.acoes || !f.pl || f.pl <= 0 || !(preco > 0)) return f;
  const pvp = (acoes: number) => preco / ((f.pl! / acoes) * acoesPorPapel);
  let acoes: number | null = f.acoes;
  if (pvp(acoes) < 0.02) acoes *= 1000;
  if (pvp(acoes) < 0.1 || pvp(acoes) > 100) acoes = null;
  return { ...f, acoes };
}

export function montarBolsa(
  escolhidos: ReturnType<typeof escolherAtivos>,
  yahoo: { dividendos: Map<string, [string, number][]>; precos: Map<string, [string, number][]> },
  papeis: Map<string, Papel>,
  balancos: Map<string, Fundamentos>,
  agora: Date,
): Bolsa {
  const ativo = (e: { ticker: string; nome: string; preco: number; volume: number }, tipo: "acao" | "etf"): AtivoBolsa => {
    const p = papelDe(papeis, e.ticker);
    const f = p ? balancos.get(p.cnpj) : undefined;
    return {
      ticker: e.ticker,
      nome: p?.empresa || e.nome,
      tipo,
      setor: tipo === "etf" ? categoriaEtf(e.ticker, e.nome) : p?.setor.replace(/^Emp\. Adm\. Part\. - /, "") || "Outros",
      preco: e.preco,
      volume: e.volume,
      precos: limparPrecos(yahoo.precos.get(e.ticker) ?? []),
      dividendos: (yahoo.dividendos.get(e.ticker) ?? []).map(([d, v]): [string, number] => [d, arred(v, 6)]),
      balanco: tipo === "acao" && f && p ? { ...conferirAcoes(f, e.preco, p.acoesPorPapel), acoesPorPapel: p.acoesPorPapel, empresa: p.empresa } : null,
    };
  };
  return {
    geradoEm: agora.toISOString(),
    acoes: escolhidos.acoes.map((e) => ativo(e, "acao")),
    etfs: escolhidos.etfs.map((e) => ativo(e, "etf")),
  };
}
