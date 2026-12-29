// Índices para comparar a carteira: IFIX e CDI (Banco Central).
// O Yahoo não guarda o histórico do índice IFIX, só o valor do dia. Usamos o XFIX11, ETF que replica o IFIX e
// reinveste os proventos (não distribui): o preço dele acompanha o retorno total do índice, menos a taxa do ETF.
// Usado só pelo gerador de dados (scripts/gerar-dados.mts). Funções de leitura testadas em comparativo.test.ts.
import { interpretarFechamentos, type GraficoYahoo } from "./yahoo";

/**
 * Série 4391 do Banco Central (SGS): CDI acumulado no mês, em % ([{ data: "01/01/2026", valor: "1.16" }]).
 * Devolve [AAAA-MM, % no mês].
 */
export function interpretarCdi(json: unknown): [string, number][] {
  if (!Array.isArray(json)) return [];
  return json
    .flatMap((x: { data?: string; valor?: string }): [string, number][] => {
      const m = x?.data?.match(/^\d{2}\/(\d{2})\/(\d{4})$/);
      const v = Number(String(x?.valor ?? "").replace(",", "."));
      return m && Number.isFinite(v) ? [[`${m[2]}-${m[1]}`, v]] : [];
    })
    .sort(([a], [b]) => a.localeCompare(b));
}

export async function baixarIfix(buscar: typeof fetch = fetch): Promise<[string, number][]> {
  const res = await buscar("https://query1.finance.yahoo.com/v8/finance/chart/XFIX11.SA?range=3y&interval=1mo", {
    headers: { "User-Agent": "Mozilla/5.0 (monitor-fiis)" },
  });
  if (!res.ok) throw new Error(`IFIX: HTTP ${res.status}`);
  const lista = interpretarFechamentos((await res.json()) as GraficoYahoo);
  if (lista.length < 12) throw new Error(`IFIX: só ${lista.length} meses`);
  return lista;
}

export async function baixarCdi(desde: Date, buscar: typeof fetch = fetch): Promise<[string, number][]> {
  const d = desde.toLocaleDateString("pt-BR", { timeZone: "UTC" }); // dd/mm/aaaa
  const res = await buscar(`https://api.bcb.gov.br/dados/serie/bcdata.sgs.4391/dados?formato=json&dataInicial=${d}`);
  if (!res.ok) throw new Error(`CDI: HTTP ${res.status}`);
  const lista = interpretarCdi(await res.json());
  if (lista.length < 12) throw new Error(`CDI: só ${lista.length} meses`);
  return lista;
}
