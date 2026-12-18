import { buscarCotacaoYahoo } from "./yahoo";

export type Preco = { ticker: string; preco: number | null; fonte: string; erro?: string };

type RespostaBrapi = { results?: Array<{ symbol?: string; regularMarketPrice?: number }>; message?: string };

export function interpretarBrapi(ticker: string, json: RespostaBrapi): Preco {
  const p = json.results?.[0]?.regularMarketPrice;
  return typeof p === "number" && p > 0
    ? { ticker, preco: p, fonte: "brapi" }
    : { ticker, preco: null, fonte: "brapi", erro: json.message ?? "sem cotação" };
}

/** Cotação pela API oficial brapi.dev (plano gratuito: 1 ativo por requisição). */
export async function buscarPrecoBrapi(ticker: string, chave: string): Promise<Preco> {
  try {
    const res = await fetch(`https://brapi.dev/api/quote/${ticker}`, { headers: { Authorization: `Bearer ${chave}` } });
    const json = (await res.json().catch(() => ({}))) as RespostaBrapi;
    if (!res.ok) return { ticker, preco: null, fonte: "brapi", erro: `HTTP ${res.status}: ${json.message ?? ""}`.trim() };
    return interpretarBrapi(ticker, json);
  } catch (e) {
    return { ticker, preco: null, fonte: "brapi", erro: e instanceof Error ? e.message : "falha de rede" };
  }
}

/** Usa a brapi quando há chave; se ela falhar ou não houver chave, tenta o Yahoo. */
export async function buscarPreco(ticker: string, chaveBrapi?: string): Promise<Preco> {
  if (chaveBrapi) {
    const p = await buscarPrecoBrapi(ticker, chaveBrapi);
    if (p.preco !== null) return p;
    console.warn(`brapi falhou para ${ticker}: ${p.erro}`);
  }
  const y = await buscarCotacaoYahoo(ticker);
  return { ticker, preco: y.preco, fonte: "yahoo", erro: y.erro };
}
