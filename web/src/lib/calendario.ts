// Agenda de proventos: últimas datas-com e previsão das próximas pelo hábito de cada fundo.
// A data de pagamento não vem nas fontes gratuitas; a data-com, sim (dia anterior à data ex).
// Funções puras, testadas em calendario.test.ts.
import { dataCom, diaDePregao } from "./datas";

const iso = (d: Date) => d.toISOString().slice(0, 10);

/** Dias de pregão do mês (mes de 1 a 12). */
export function pregoesDoMes(ano: number, mes: number): string[] {
  const dias: string[] = [];
  for (let d = new Date(Date.UTC(ano, mes - 1, 1, 12)); d.getUTCMonth() === mes - 1; d = new Date(d.getTime() + 86_400_000)) {
    if (diaDePregao(iso(d))) dias.push(iso(d));
  }
  return dias;
}

/** Próximo dia de pregão depois do dia informado. */
export function proximoPregao(dia: string): string {
  let d = new Date(`${dia}T12:00:00Z`);
  do d = new Date(d.getTime() + 86_400_000);
  while (!diaDePregao(iso(d)));
  return iso(d);
}

/**
 * Hábito do fundo: "n-ésimo pregão do mês", "n-ésimo pregão antes do fim do mês"
 * ou "dia n do calendário" (se não houver pregão, o pregão anterior).
 */
export type Padrao = { tipo: "inicio" | "fim" | "dia"; n: number };

/** Dia n do mês ou, sem pregão nele, o pregão anterior. */
function diaFixo(ano: number, mes: number, n: number): string | null {
  const ultimo = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  if (n > ultimo) return null;
  let d = new Date(Date.UTC(ano, mes - 1, n, 12));
  while (!diaDePregao(iso(d))) d = new Date(d.getTime() - 86_400_000);
  return d.getUTCMonth() === mes - 1 ? iso(d) : null;
}

/** Descobre o hábito pelas últimas datas-com (precisa de pelo menos 3 meses seguidos com o mesmo padrão). */
export function padraoDataCom(datasCom: string[]): Padrao | null {
  const ultimas = [...new Set(datasCom)].sort().slice(-4);
  if (ultimas.length < 3) return null;
  const pos = ultimas.map((d) => {
    const lista = pregoesDoMes(Number(d.slice(0, 4)), Number(d.slice(5, 7)));
    const i = lista.indexOf(d);
    return { inicio: i + 1, fim: lista.length - i };
  });
  if (pos.some((p) => p.inicio === 0)) return null;
  const igual = (k: "inicio" | "fim") => pos.every((p) => p[k] === pos[0][k]);
  // "Último dia útil" é o hábito mais comum; ele vence quando os dois servem
  if (igual("fim")) return { tipo: "fim", n: pos[0].fim };
  if (igual("inicio")) return { tipo: "inicio", n: pos[0].inicio };
  // Dia fixo: o maior dia visto é o pretendido; os outros caíram em fim de semana ou feriado
  const n = Math.max(...ultimas.map((d) => Number(d.slice(8, 10))));
  if (ultimas.every((d) => diaFixo(Number(d.slice(0, 4)), Number(d.slice(5, 7)), n) === d)) return { tipo: "dia", n };
  return null;
}

/** Data-com prevista no mês (mes de 1 a 12) pelo hábito. */
export function dataPeloPadrao(p: Padrao, ano: number, mes: number): string | null {
  if (p.tipo === "dia") return diaFixo(ano, mes, p.n);
  const lista = pregoesDoMes(ano, mes);
  const i = p.tipo === "inicio" ? p.n - 1 : lista.length - p.n;
  return lista[i] ?? null;
}

export type EventoProvento = {
  ticker: string;
  dataCom: string;
  dataEx: string;
  valorPorCota: number;
  cotas: number;
  total: number;
  previsto: boolean; // true = previsão pelo hábito; false = data já anunciada
};

/**
 * Agenda de um fundo: proventos anunciados com data-com a partir de "desde" e previsões até "ate".
 * proventos = [data ex, valor] oficiais, em ordem.
 */
export function agendaFundo(ticker: string, cotas: number, proventos: [string, number][], desde: string, ate: string): EventoProvento[] {
  const eventos: EventoProvento[] = [];
  const comDatas = proventos.map(([ex, v]) => ({ ex, com: dataCom(ex), v })).filter((p) => p.v > 0);
  for (const p of comDatas)
    if (p.com >= desde && p.com <= ate) eventos.push({ ticker, dataCom: p.com, dataEx: p.ex, valorPorCota: p.v, cotas, total: p.v * cotas, previsto: false });

  const padrao = padraoDataCom(comDatas.map((p) => p.com));
  if (!padrao || !comDatas.length) return eventos;
  // Valor previsto: mediana dos últimos 3 (ignora um mês extraordinário)
  const ult = comDatas
    .slice(-3)
    .map((p) => p.v)
    .sort((a, b) => a - b);
  const valor = ult[Math.floor(ult.length / 2)];
  const ultimoMes = comDatas.at(-1)!.com.slice(0, 7);
  let [a, m] = desde.slice(0, 7).split("-").map(Number);
  for (let k = 0; k < 4; k++, m === 12 ? ((m = 1), a++) : m++) {
    const mes = `${a}-${String(m).padStart(2, "0")}`;
    if (mes <= ultimoMes) continue; // mês com data já anunciada
    const com = dataPeloPadrao(padrao, a, m);
    if (!com || com < desde || com > ate) continue;
    eventos.push({ ticker, dataCom: com, dataEx: proximoPregao(com), valorPorCota: valor, cotas, total: valor * cotas, previsto: true });
  }
  return eventos;
}

/** Texto do hábito para mostrar ("último dia útil do mês", "5º dia útil do mês"). */
export function descreverPadrao(p: Padrao): string {
  if (p.tipo === "fim") return p.n === 1 ? "último dia útil do mês" : `${p.n === 2 ? "penúltimo" : `${p.n}º antes do último`} dia útil do mês`;
  if (p.tipo === "dia") return `dia ${p.n} de cada mês (ou o dia útil anterior)`;
  return `${p.n}º dia útil do mês`;
}

/** Arquivo .ics (calendário do celular ou do Google) com as datas-com. */
export function gerarIcs(eventos: EventoProvento[], agora = new Date()): string {
  const carimbo = agora.toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  const linhas = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Monitor de FIIs//Agenda de proventos//PT", "CALSCALE:GREGORIAN", "X-WR-CALNAME:Proventos FIIs"];
  for (const e of eventos) {
    const dia = e.dataCom.replace(/-/g, "");
    const fim = proximoDia(e.dataCom).replace(/-/g, "");
    linhas.push(
      "BEGIN:VEVENT",
      `UID:${e.ticker}-${dia}@monitor-fiis`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${dia}`,
      `DTEND;VALUE=DATE:${fim}`,
      `SUMMARY:Data-com ${e.ticker}${e.previsto ? " (previsão)" : ""}`,
      `DESCRIPTION:Último dia para comprar e receber o provento. ${e.previsto ? "Previsão de" : ""} ${brl(e.valorPorCota)} por cota\\, cerca de ${brl(e.total)} nas suas ${e.cotas} cotas.`.replace(
        /\s+/g,
        " ",
      ),
      "END:VEVENT",
    );
  }
  linhas.push("END:VCALENDAR");
  return linhas.join("\r\n");
}

function proximoDia(dia: string): string {
  return iso(new Date(new Date(`${dia}T12:00:00Z`).getTime() + 86_400_000));
}
