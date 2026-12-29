// Comparação de fundos lado a lado: para cada critério, diz qual fundo vai melhor
// e conta quantos critérios cada um vence. Funções puras, testadas em comparar.test.ts.

export type ItemComparado = {
  ticker: string;
  dy12m: number;
  pvp: number; // 0 = sem dado
  mesesPagos: number;
  tendencia: number;
  cv: number; // variação dos proventos mês a mês (menor = mais estável)
  vpVar12m: number | null;
  patrimonio: number | null;
  cotistas: number | null;
  volume: number | null;
  taxaAdm: number | null;
  vacancia?: number | null;
  dividaPct?: number | null;
  nota: number | null;
};

type Sentido = "maior" | "menor";

/** Critérios que contam para o placar, com o sentido do "melhor". */
export const CRITERIOS_COMPARACAO: { chave: keyof ItemComparado; rotulo: string; sentido: Sentido }[] = [
  { chave: "nota", rotulo: "Nota da recomendação", sentido: "maior" },
  { chave: "dy12m", rotulo: "DY 12 meses", sentido: "maior" },
  { chave: "pvp", rotulo: "P/VP", sentido: "menor" },
  { chave: "mesesPagos", rotulo: "Meses com provento", sentido: "maior" },
  { chave: "cv", rotulo: "Estabilidade dos proventos", sentido: "menor" },
  { chave: "tendencia", rotulo: "Tendência dos proventos", sentido: "maior" },
  { chave: "vpVar12m", rotulo: "Valor patrimonial em 12 meses", sentido: "maior" },
  { chave: "patrimonio", rotulo: "Patrimônio", sentido: "maior" },
  { chave: "volume", rotulo: "Liquidez", sentido: "maior" },
  { chave: "taxaAdm", rotulo: "Taxa de administração", sentido: "menor" },
  { chave: "vacancia", rotulo: "Vacância", sentido: "menor" },
  { chave: "dividaPct", rotulo: "Dívidas e obrigações", sentido: "menor" },
];

function valor(item: ItemComparado, chave: keyof ItemComparado): number | null {
  const v = item[chave];
  if (typeof v !== "number" || !Number.isFinite(v)) return null;
  if (chave === "pvp" && v <= 0) return null;
  if (chave === "cv" && item.mesesPagos === 0) return null;
  return v;
}

/** Tickers que vencem o critério (empates contam para todos). Vazio se menos de 2 fundos têm o dado. */
export function melhoresNoCriterio(itens: ItemComparado[], chave: keyof ItemComparado, sentido: Sentido): string[] {
  const comDado = itens.map((i) => ({ t: i.ticker, v: valor(i, chave) })).filter((x): x is { t: string; v: number } => x.v !== null);
  if (comDado.length < 2) return [];
  const alvo = sentido === "maior" ? Math.max(...comDado.map((x) => x.v)) : Math.min(...comDado.map((x) => x.v));
  const vencedores = comDado.filter((x) => Math.abs(x.v - alvo) < 1e-9).map((x) => x.t);
  return vencedores.length === comDado.length ? [] : vencedores; // todos iguais: ninguém vence
}

export type ResultadoComparacao = {
  melhores: Record<string, string[]>; // chave do critério -> tickers vencedores
  placar: { ticker: string; vitorias: number }[]; // do que mais vence para o que menos vence
  destaque: string | null; // fundo que vence mais critérios, se for único
};

export function comparar(itens: ItemComparado[]): ResultadoComparacao {
  const melhores: Record<string, string[]> = {};
  const vitorias = new Map(itens.map((i) => [i.ticker, 0]));
  for (const c of CRITERIOS_COMPARACAO) {
    const v = melhoresNoCriterio(itens, c.chave, c.sentido);
    melhores[c.chave] = v;
    for (const t of v) vitorias.set(t, (vitorias.get(t) ?? 0) + 1);
  }
  const placar = [...vitorias.entries()].map(([ticker, n]) => ({ ticker, vitorias: n })).sort((a, b) => b.vitorias - a.vitorias);
  const destaque = placar.length >= 2 && placar[0].vitorias > placar[1].vitorias ? placar[0].ticker : null;
  return { melhores, placar, destaque };
}

/** Lê "?t=A,B,C" e devolve até 4 tickers válidos, sem repetir. */
export function lerTickers(param: string | null, limite = 4): string[] {
  const lista = (param ?? "")
    .toUpperCase()
    .split(/[,\s;]+/)
    .filter((t) => /^[A-Z]{4}\d{2}$/.test(t));
  return [...new Set(lista)].slice(0, limite);
}
