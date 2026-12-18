// Proventos oficiais (valor anunciado e data ex) pelo Yahoo Finance, que republica os anúncios da B3.
// Não exige chave. Usado só pelo gerador de dados (scripts/gerar-dados.mts), nunca pelo navegador.

type GraficoYahoo = {
  chart?: { result?: Array<{ events?: { dividends?: Record<string, { amount?: number; date?: number }> } }> | null; error?: unknown };
};

/** Data no horário de Brasília (AAAA-MM-DD) de um instante em segundos. */
function dataBrasilia(segundos: number): string {
  return new Date((segundos - 3 * 3600) * 1000).toISOString().slice(0, 10);
}

/**
 * Lê a resposta de /v8/finance/chart/{TICKER}.SA?events=div.
 * Devolve [data ex, R$ por cota], em ordem de data. Pagamentos no mesmo dia são somados.
 */
export function interpretarDividendos(json: GraficoYahoo): [string, number][] {
  const brutos = json.chart?.result?.[0]?.events?.dividends ?? {};
  const porDia = new Map<string, number>();
  for (const d of Object.values(brutos)) {
    if (typeof d.amount !== "number" || !(d.amount > 0) || typeof d.date !== "number") continue;
    const dia = dataBrasilia(d.date);
    porDia.set(dia, (porDia.get(dia) ?? 0) + d.amount);
  }
  return [...porDia.entries()].map(([dia, v]): [string, number] => [dia, Math.round(v * 1e6) / 1e6]).sort(([a], [b]) => a.localeCompare(b));
}

const espera = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Baixa os proventos de vários fundos, poucos por vez e com pausa entre pedidos: o Yahoo bloqueia
 * por alguns segundos (HTTP 429) quem pede rápido demais. Fundo que falha fica de fora (o site usa a CVM).
 */
export async function baixarDividendos(
  tickers: string[],
  opcoes: { concorrencia?: number; pausa?: number; buscar?: typeof fetch } = {},
): Promise<{ dados: Map<string, [string, number][]>; falhas: number; erros: Record<string, number> }> {
  const { concorrencia = 2, pausa = 300, buscar = fetch } = opcoes;
  const dados = new Map<string, [string, number][]>();
  const erros: Record<string, number> = {};
  let falhas = 0;
  let proximo = 0;

  async function trabalhador() {
    while (proximo < tickers.length) {
      const t = tickers[proximo++];
      for (let tentativa = 1; tentativa <= 4; tentativa++) {
        let motivo = "";
        try {
          const res = await buscar(`https://query1.finance.yahoo.com/v8/finance/chart/${t}.SA?range=2y&interval=1mo&events=div`, {
            headers: { "User-Agent": "Mozilla/5.0 (monitor-fiis)" },
          });
          if (res.status === 404) break; // fundo sem página no Yahoo
          if (res.ok) {
            const lista = interpretarDividendos((await res.json()) as GraficoYahoo);
            if (lista.length) dados.set(t, lista);
            break;
          }
          motivo = `HTTP ${res.status}`;
        } catch (e) {
          motivo = e instanceof Error ? e.message : "erro";
        }
        if (tentativa === 4) {
          falhas++;
          erros[motivo] = (erros[motivo] ?? 0) + 1;
        } else await espera(motivo === "HTTP 429" ? 10_000 * tentativa : 2_000 * tentativa);
      }
      await espera(pausa);
    }
  }

  await Promise.all(Array.from({ length: concorrencia }, trabalhador));
  return { dados, falhas, erros };
}
