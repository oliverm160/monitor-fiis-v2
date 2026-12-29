// Dias de pregão da B3, para achar a data-com (último dia com direito ao provento).
// Funções puras, testadas em datas.test.ts.

/** Domingo de Páscoa (algoritmo de Meeus/Jones/Butcher), em UTC. */
export function pascoa(ano: number): Date {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(Date.UTC(ano, mes - 1, dia));
}

const iso = (d: Date) => d.toISOString().slice(0, 10);
const somaDias = (d: Date, n: number) => new Date(d.getTime() + n * 86_400_000);

/** Dias sem pregão na B3 no ano (feriados nacionais, Carnaval, Sexta-Feira Santa, Corpus Christi, 24 e 31/12). */
export function feriadosB3(ano: number): Set<string> {
  const fixos = ["01-01", "04-21", "05-01", "09-07", "10-12", "11-02", "11-15", "11-20", "12-24", "12-25", "12-31"].map((md) => `${ano}-${md}`);
  const p = pascoa(ano);
  const moveis = [somaDias(p, -48), somaDias(p, -47), somaDias(p, -2), somaDias(p, 60)].map(iso); // Carnaval (2a e 3a), Sexta Santa, Corpus Christi
  return new Set([...fixos, ...moveis]);
}

export function diaDePregao(dataIso: string): boolean {
  const d = new Date(`${dataIso}T12:00:00Z`);
  const semana = d.getUTCDay();
  return semana !== 0 && semana !== 6 && !feriadosB3(d.getUTCFullYear()).has(dataIso);
}

/** Data-com: o último dia de pregão antes da data ex. */
export function dataCom(dataEx: string): string {
  let d = new Date(`${dataEx}T12:00:00Z`);
  do d = somaDias(d, -1);
  while (!diaDePregao(iso(d)));
  return iso(d);
}

/** "2026-11-03" -> "03/11/2026" */
export const dataBR = (dataIso: string) => dataIso.split("-").reverse().join("/");

/**
 * Pregões cujos dados já deveriam estar no site e não estão.
 * A atualização roda às 18h30 de Brasília nos dias de pregão; damos até as 22h (01h UTC do dia seguinte) de folga.
 */
export function pregoesAtrasados(geradoEm: string, agora: Date): number {
  const diaBrasilia = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10);
  const gerado = diaBrasilia(new Date(geradoEm));
  let faltam = 0;
  // O pregão D já deveria estar no site a partir de D+1 às 01h UTC, ou seja, quando D <= data UTC de (agora - 25h)
  let d = new Date(agora.getTime() - 25 * 3_600_000);
  for (let i = 0; i < 60; i++, d = new Date(d.getTime() - 86_400_000)) {
    const dia = d.toISOString().slice(0, 10);
    if (dia <= gerado) break;
    if (diaDePregao(dia)) faltam++;
  }
  return faltam;
}
