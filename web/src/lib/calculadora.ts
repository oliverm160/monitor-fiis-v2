// Calculadora de proventos: quanto investir para uma renda, quanto rende um valor e busca por provento.
// Usa o provento médio dos últimos 12 meses (não é garantia de pagamento futuro). Testado em calculadora.test.ts.

export type FundoRenda = { ticker: string; preco: number; mediaMensal: number };

export type Compra = { ticker: string; cotas: number; custo: number; rendaMensal: number };

/** Quanto um valor investido em um fundo rende por mês (só cotas inteiras). */
export function rendaDoValor(valor: number, f: FundoRenda) {
  const cotas = f.preco > 0 ? Math.floor(valor / f.preco + 1e-9) : 0;
  const custo = cotas * f.preco;
  return { cotas, custo, sobra: Math.max(valor - custo, 0), mensal: cotas * f.mediaMensal, anual: cotas * f.mediaMensal * 12 };
}

/** Quantas cotas de um fundo são precisas para receber a meta por mês. */
export function cotasParaMeta(meta: number, f: FundoRenda) {
  const cotas = f.mediaMensal > 0 ? Math.ceil(meta / f.mediaMensal - 1e-9) : 0;
  return { cotas, custo: cotas * f.preco };
}

/**
 * Divide a meta de renda por igual entre os fundos e calcula as cotas de cada um.
 * Devolve o total a investir e a renda que essa compra gera (um pouco acima da meta, por causa das cotas inteiras).
 */
export function planoParaMeta(meta: number, fundos: FundoRenda[]): { compras: Compra[]; total: number; renda: number } {
  const validos = fundos.filter((f) => f.preco > 0 && f.mediaMensal > 0);
  if (!(meta > 0) || !validos.length) return { compras: [], total: 0, renda: 0 };
  const parte = meta / validos.length;
  const compras = validos.map((f) => {
    const { cotas, custo } = cotasParaMeta(parte, f);
    return { ticker: f.ticker, cotas, custo, rendaMensal: cotas * f.mediaMensal };
  });
  return { compras, total: soma(compras.map((c) => c.custo)), renda: soma(compras.map((c) => c.rendaMensal)) };
}

/** Quantos meses guardando um valor por mês até a renda chegar na meta, reinvestindo os proventos. */
export function mesesAteMeta(meta: number, aporteMensal: number, dyMensal: number, limite = 600): number | null {
  if (!(meta > 0) || !(dyMensal > 0) || !(aporteMensal > 0)) return null;
  const alvo = meta / dyMensal; // patrimônio que paga a meta
  let patrimonio = 0;
  for (let m = 1; m <= limite; m++) {
    patrimonio = patrimonio * (1 + dyMensal) + aporteMensal;
    if (patrimonio >= alvo) return m;
  }
  return null;
}

// ---------- Busca por provento ----------

export type LinhaBusca = FundoRenda & { setor: string; dy12m: number; mesesPagos: number };
export type FiltroBusca = { dyMin: number; precoMax: number | null; setor: string; somenteTodoMes: boolean; ordem: "rende" | "provento" | "preco" };

/** Quanto R$ 1.000 investidos rendem por mês (com cotas inteiras). */
export const rendePorMil = (f: FundoRenda) => rendaDoValor(1000, f).mensal;

export function buscarProventos<T extends LinhaBusca>(linhas: T[], f: FiltroBusca): T[] {
  const lista = linhas.filter(
    (l) =>
      l.mediaMensal > 0 &&
      l.dy12m >= f.dyMin &&
      (f.precoMax === null || l.preco <= f.precoMax) &&
      (!f.setor || l.setor === f.setor) &&
      (!f.somenteTodoMes || l.mesesPagos >= 12),
  );
  const chave = (l: T) => (f.ordem === "rende" ? -rendePorMil(l) : f.ordem === "provento" ? -l.mediaMensal : l.preco);
  return lista.sort((a, b) => chave(a) - chave(b) || a.ticker.localeCompare(b.ticker));
}

const soma = (v: number[]) => Math.round(v.reduce((s, x) => s + x, 0) * 100) / 100;
