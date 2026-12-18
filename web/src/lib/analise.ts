// Regras de análise de FIIs. Funções puras, sem rede, testadas em analise.test.ts.

export type Provento = { data: string; valor: number }; // data ISO (AAAA-MM-DD), valor por cota

export type MetricasProventos = {
  ultimo: number;
  total12m: number; // tudo o que foi distribuído
  extraordinario: boolean; // houve mês muito acima do normal (venda de imóvel, etc.)
  mediaMensal: number;
  dy12m: number;
  mesesPagos: number;
  tendenciaPct: number;
  cv: number;
  ultimos12m: Provento[];
};

const DIA = 86_400_000;

function mesesAtras(hoje: Date, meses: number): Date {
  const d = new Date(hoje);
  d.setMonth(d.getMonth() - meses);
  return d;
}

export function metricasProventos(proventos: Provento[], preco: number, hoje = new Date()): MetricasProventos {
  const limite = mesesAtras(hoje, 12);
  const meio = mesesAtras(hoje, 6);
  const p12 = proventos
    .filter((p) => new Date(p.data) >= limite && new Date(p.data) <= new Date(hoje.getTime() + DIA))
    .sort((a, b) => a.data.localeCompare(b.data));

  if (p12.length === 0) {
    return { ultimo: 0, total12m: 0, extraordinario: false, mediaMensal: 0, dy12m: 0, mesesPagos: 0, tendenciaPct: 0, cv: 0, ultimos12m: [] };
  }

  const brutos = p12.map((p) => p.valor);
  const total = brutos.reduce((s, v) => s + v, 0);
  // Meses acima de 2,5x a mediana são tratados como extraordinários e limitados a esse teto
  // no DY, na média e no score: não se repetem e inflariam o rendimento esperado.
  const positivos = brutos.filter((v) => v > 0).sort((a, b) => a - b);
  const mediana = positivos.length ? positivos[Math.floor((positivos.length - 1) / 2)] : 0;
  const teto = mediana * 2.5;
  const valores = positivos.length >= 4 ? brutos.map((v) => Math.min(v, teto)) : brutos;
  const extraordinario = valores.some((v, i) => v < brutos[i]);
  const recorrente = valores.reduce((s, v) => s + v, 0);
  const mesesPagos = new Set(p12.filter((p) => p.valor > 0).map((p) => p.data.slice(0, 7))).size;
  const media = (xs: number[]) => xs.reduce((s, v) => s + v, 0) / xs.length;

  const recentes = p12.flatMap((p, i) => (new Date(p.data) >= meio ? [valores[i]] : []));
  const antigos = p12.flatMap((p, i) => (new Date(p.data) < meio ? [valores[i]] : []));
  const tendencia =
    recentes.length && antigos.length && media(antigos) > 0 ? (media(recentes) / media(antigos) - 1) * 100 : 0;

  const m = media(valores);
  const desvio = Math.sqrt(media(valores.map((v) => (v - m) ** 2)));
  const cv = valores.length > 1 && m > 0 ? Math.round((desvio / m) * 1e6) / 1e6 : 0;

  return {
    ultimo: brutos[brutos.length - 1],
    total12m: total,
    extraordinario,
    mediaMensal: recorrente / 12,
    dy12m: preco > 0 ? (recorrente / preco) * 100 : 0,
    mesesPagos,
    tendenciaPct: tendencia,
    cv,
    ultimos12m: p12,
  };
}

/**
 * Score de oportunidade (0 a 100).
 * DY (40) + desconto sobre o VP com teto (25) + meses pagos (20) + estabilidade (15).
 * P/VP abaixo de 0,70 é tratado como sinal de risco, não como barganha.
 */
export function calcularScore(dy12m: number, pvp: number, mesesPagos: number, tendenciaPct: number, cv: number): number {
  const notaDy = Math.min(Math.max(dy12m, 0) / 14, 1) * 40;

  let notaDesc = 0;
  if (pvp > 0 && pvp < 0.7) notaDesc = 10;
  else if (pvp >= 0.7) {
    const desconto = Math.min(Math.max(1 - pvp, 0), 0.2);
    notaDesc = (desconto / 0.2) * 25;
    if (pvp > 1.05) notaDesc -= Math.min((pvp - 1.05) * 100, 10);
  }

  const notaConsist = (Math.min(mesesPagos, 12) / 12) * 20;

  let notaEstab = 15 - Math.min(cv, 1) * 7.5;
  if (tendenciaPct < 0) notaEstab -= Math.min(Math.abs(tendenciaPct) / 20, 1) * 7.5;
  notaEstab = Math.max(notaEstab, 0);

  const total = notaDy + notaDesc + notaConsist + notaEstab;
  return Math.round(Math.min(Math.max(total, 0), 100) * 10) / 10;
}

export function alertasFundo(pvp: number, mesesPagos: number, tendenciaPct: number, dy12m: number, extraordinario = false): string[] {
  const a: string[] = [];
  if (extraordinario) a.push("Distribuição extraordinária no período (desconsiderada no DY)");
  if (pvp > 0 && pvp < 0.7) a.push("P/VP muito baixo: investigue vacância e inadimplência");
  if (pvp > 1.1) a.push("Negociado com ágio alto");
  if (mesesPagos < 10) a.push(`Pagou só ${mesesPagos} de 12 meses`);
  if (tendenciaPct <= -10) a.push(`Proventos caindo (${tendenciaPct.toFixed(0)}%)`);
  if (dy12m > 16) a.push("DY anormalmente alto: pode ser não recorrente");
  return a;
}

/** Cotas necessárias para que o provento mensal compre 1 cota nova sozinho. */
export function numeroMagico(preco: number, mediaMensal: number): number {
  if (preco <= 0 || mediaMensal <= 0) return 0;
  return Math.ceil(preco / mediaMensal);
}

export type Candidato = { ticker: string; setor: string; preco: number; score: number; mediaMensal: number };
export type LinhaAporte = { ticker: string; setor: string; cotas: number; preco: number; valor: number; rendaExtra: number };

/**
 * Distribui um aporte em cotas inteiras: prioriza Score alto e setores com pouco peso
 * na carteira, respeitando um teto por fundo.
 */
export function sugerirAporte(
  valor: number,
  candidatos: Candidato[],
  pesoSetorPct: Record<string, number>,
  tetoPorFundoPct = 40,
  maxFundos = 5,
): LinhaAporte[] {
  if (valor <= 0 || candidatos.length === 0) return [];
  const ordenados = [...candidatos]
    .map((c) => ({
      ...c,
      prioridade: c.score * (1 + 0.3 * (1 - Math.min(((pesoSetorPct[c.setor] ?? 0) / 100) * 3, 1))),
    }))
    .sort((a, b) => b.prioridade - a.prioridade)
    .filter((c) => c.preco > 0 && c.preco <= valor);
  // Escolhe os melhores, com no máximo 2 fundos do mesmo setor por aporte (diversificação)
  const porSetor = new Map<string, number>();
  const escolhidos = ordenados.filter((c) => {
    const n = porSetor.get(c.setor) ?? 0;
    if (n >= 2) return false;
    porSetor.set(c.setor, n + 1);
    return true;
  });
  const selecionados = (escolhidos.length >= Math.min(maxFundos, ordenados.length) ? escolhidos : ordenados).slice(0, Math.max(1, maxFundos));

  const teto = (valor * tetoPorFundoPct) / 100;
  const cotas = new Map<string, number>();
  const gasto = new Map<string, number>();
  let restante = valor;
  let comprou = true;
  while (comprou) {
    comprou = false;
    for (const c of selecionados) {
      const g = gasto.get(c.ticker) ?? 0;
      if (c.preco > 0 && c.preco <= restante + 1e-9 && g + c.preco <= Math.max(teto, c.preco) + 1e-9) {
        cotas.set(c.ticker, (cotas.get(c.ticker) ?? 0) + 1);
        gasto.set(c.ticker, g + c.preco);
        restante -= c.preco;
        comprou = true;
      }
    }
  }
  return selecionados
    .filter((c) => cotas.get(c.ticker))
    .map((c) => {
      const q = cotas.get(c.ticker)!;
      return { ticker: c.ticker, setor: c.setor, cotas: q, preco: c.preco, valor: q * c.preco, rendaExtra: q * c.mediaMensal };
    });
}

export function formatarBRL(v: number): string {
  return v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
}

export function formatarPct(v: number, casas = 2): string {
  return `${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
}
