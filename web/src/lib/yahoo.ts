import type { Provento } from "./analise";

export type Cotacao = { ticker: string; preco: number | null; proventos: Provento[]; erro?: string };

export const TICKER_VALIDO = /^[A-Z]{4}1[1-3]$/;

type RespostaChart = {
  chart?: {
    result?: Array<{
      meta?: { regularMarketPrice?: number };
      events?: { dividends?: Record<string, { amount: number; date: number }> };
    }>;
    error?: { description?: string } | null;
  };
};

/** Converte a resposta do endpoint de gráfico do Yahoo em preço + proventos. */
export function interpretarChart(ticker: string, json: RespostaChart): Cotacao {
  const r = json.chart?.result?.[0];
  if (!r) return { ticker, preco: null, proventos: [], erro: json.chart?.error?.description ?? "sem dados" };
  const preco = typeof r.meta?.regularMarketPrice === "number" ? r.meta.regularMarketPrice : null;
  const proventos = Object.values(r.events?.dividends ?? {})
    .map((d) => ({ data: new Date(d.date * 1000).toISOString().slice(0, 10), valor: d.amount }))
    .sort((a, b) => a.data.localeCompare(b.data));
  return { ticker, preco, proventos };
}

export async function buscarCotacaoYahoo(ticker: string): Promise<Cotacao> {
  const url = `https://query1.finance.yahoo.com/v8/finance/chart/${ticker}.SA?range=2y&interval=1mo&events=div`;
  try {
    const res = await fetch(url, { headers: { "User-Agent": "Mozilla/5.0 (compatible; monitor-fiis)" } });
    if (!res.ok) return { ticker, preco: null, proventos: [], erro: `HTTP ${res.status}` };
    return interpretarChart(ticker, (await res.json()) as RespostaChart);
  } catch (e) {
    return { ticker, preco: null, proventos: [], erro: e instanceof Error ? e.message : "falha de rede" };
  }
}
