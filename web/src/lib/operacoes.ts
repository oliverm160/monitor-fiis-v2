// Histórico de compras e vendas: preço médio, lucro nas vendas e imposto de renda (FII e Fiagro).
// Funções puras, testadas em operacoes.test.ts.
//
// Regras usadas (pessoa física, operações em bolsa):
// - Preço médio: soma do que foi pago (cotas x preço + taxas) dividida pelas cotas. Venda não muda o preço médio.
// - Lucro na venda: valor vendido menos taxas menos o custo das cotas pelo preço médio.
// - Imposto: 20% do lucro do mês, sem a isenção de R$ 20 mil das ações. Prejuízo de meses anteriores abate o lucro.
// - IRRF ("dedo-duro"): 0,005% do valor vendido, retido pela corretora, é descontado do imposto.
// - DARF abaixo de R$ 10 não é pago: o valor passa para o mês seguinte.
// - Vencimento: último dia útil do mês seguinte ao da venda. Código 6015.
import { diaDePregao } from "./datas";

export type TipoOperacao = "compra" | "venda";

export type Operacao = {
  id: string;
  ticker: string;
  tipo: TipoOperacao;
  data: string; // AAAA-MM-DD; "" = saldo inicial sem data (posição que já existia antes do histórico)
  cotas: number;
  preco: number; // por cota
  taxas: number; // corretagem e emolumentos da operação inteira
};

export type Posicao = { ticker: string; cotas: number; precoMedio: number; custo: number };

export type Venda = {
  id: string;
  ticker: string;
  data: string;
  cotas: number;
  valor: number; // valor bruto vendido
  custo: number; // cotas x preço médio
  lucro: number; // valor - taxas - custo
};

export type MesApurado = {
  mes: string; // AAAA-MM
  vendas: number;
  lucro: number;
  prejuizoUsado: number;
  base: number;
  imposto: number;
  irrf: number;
  irrfUsado: number;
  devido: number; // imposto do mês - IRRF + valor que ficou do mês anterior por ser menor que R$ 10
  pagar: number; // o que vai no DARF (0 se ficou abaixo de R$ 10)
  vencimento: string;
  prejuizoAcumulado: number; // a compensar nos meses seguintes
};

export const ALIQUOTA = 0.2;
export const IRRF = 0.00005;
export const DARF_MINIMO = 10;
export const CODIGO_DARF = "6015";

const centavos = (v: number) => Math.round(v * 100) / 100;

/** Ordem em que as operações aconteceram: saldo inicial primeiro, depois por data e, no mesmo dia, pela ordem de cadastro. */
export function ordenar(ops: Operacao[]): Operacao[] {
  return [...ops].sort((a, b) => a.data.localeCompare(b.data) || a.id.localeCompare(b.id));
}

/** Refaz a carteira a partir das operações. Só considera operações até a data informada (inclusive), se houver. */
export function consolidar(ops: Operacao[], ate?: string) {
  const estado = new Map<string, { cotas: number; custo: number }>();
  const vendas: Venda[] = [];
  const erros: string[] = [];
  for (const o of ordenar(ops)) {
    if (ate !== undefined && o.data > ate) continue;
    const e = estado.get(o.ticker) ?? { cotas: 0, custo: 0 };
    if (o.tipo === "compra") {
      e.cotas += o.cotas;
      e.custo += o.cotas * o.preco + o.taxas;
    } else {
      if (o.cotas > e.cotas) {
        erros.push(`Venda de ${o.cotas} cotas de ${o.ticker} em ${o.data || "data sem informação"}, mas só havia ${e.cotas}.`);
      }
      const vendidas = Math.min(o.cotas, e.cotas);
      const pm = e.cotas ? e.custo / e.cotas : 0;
      const custo = pm * vendidas;
      const valor = o.cotas * o.preco;
      vendas.push({ id: o.id, ticker: o.ticker, data: o.data, cotas: o.cotas, valor, custo, lucro: valor - o.taxas - custo });
      e.cotas -= vendidas;
      e.custo = e.cotas ? e.custo - custo : 0;
    }
    estado.set(o.ticker, e);
  }
  const posicoes: Posicao[] = [...estado.entries()]
    .filter(([, e]) => e.cotas > 0)
    .map(([ticker, e]) => ({ ticker, cotas: e.cotas, precoMedio: e.custo / e.cotas, custo: e.custo }))
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
  return { posicoes, vendas, erros };
}

/** Cotas de um fundo que você tinha no fim do dia informado (inclusive). */
export function cotasEm(ops: Operacao[], ticker: string, dia: string): number {
  return consolidar(
    ops.filter((o) => o.ticker === ticker),
    dia,
  ).posicoes[0]?.cotas ?? 0;
}

/** Último dia útil do mês seguinte (AAAA-MM -> AAAA-MM-DD). */
export function vencimentoDarf(mes: string): string {
  const [a, m] = mes.split("-").map(Number);
  // dia 0 do mês m+2 = último dia do mês m+1 (meses do Date começam em 0)
  let d = new Date(Date.UTC(a, m + 1, 0, 12));
  while (!diaDePregao(d.toISOString().slice(0, 10))) d = new Date(d.getTime() - 86_400_000);
  return d.toISOString().slice(0, 10);
}

/** Imposto mês a mês, só nos meses com venda, levando prejuízo, IRRF e valores abaixo de R$ 10 adiante. */
export function apurar(vendas: Venda[]): MesApurado[] {
  const porMes = new Map<string, Venda[]>();
  for (const v of vendas) {
    const mes = v.data.slice(0, 7);
    if (!mes) continue;
    porMes.set(mes, [...(porMes.get(mes) ?? []), v]);
  }
  let prejuizo = 0;
  let irrfSobra = 0;
  let pendente = 0;
  return [...porMes.keys()].sort().map((mes) => {
    const lista = porMes.get(mes)!;
    const total = lista.reduce((s, v) => s + v.valor, 0);
    const lucro = lista.reduce((s, v) => s + v.lucro, 0);
    let prejuizoUsado = 0;
    if (lucro < 0) prejuizo += -lucro;
    else {
      prejuizoUsado = Math.min(prejuizo, lucro);
      prejuizo -= prejuizoUsado;
    }
    const base = Math.max(0, lucro - prejuizoUsado);
    const imposto = base * ALIQUOTA;
    const irrf = total * IRRF;
    irrfSobra += irrf;
    const irrfUsado = Math.min(irrfSobra, imposto);
    irrfSobra -= irrfUsado;
    const devido = centavos(imposto - irrfUsado + pendente);
    const pagar = devido >= DARF_MINIMO ? devido : 0;
    pendente = pagar ? 0 : devido;
    return {
      mes,
      vendas: total,
      lucro,
      prejuizoUsado,
      base,
      imposto,
      irrf,
      irrfUsado,
      devido,
      pagar,
      vencimento: vencimentoDarf(mes),
      prejuizoAcumulado: prejuizo,
    };
  });
}

/**
 * Proventos que você recebeu de um fundo no ano, pelas cotas que tinha em cada data.
 * Oficiais: [data ex, valor] — tem direito quem tinha a cota no dia anterior (data-com).
 * CVM: [mês, valor] — estimativa pelas cotas no fim do mês anterior.
 */
export function proventosRecebidos(ops: Operacao[], ticker: string, proventos: [string, number][], fonte: "oficial" | "cvm" | null, ano: number) {
  let total = 0;
  for (const [data, valor] of proventos) {
    if (!data.startsWith(String(ano))) continue;
    const corte = fonte === "oficial" ? diaAnterior(data) : diaAnterior(`${data.slice(0, 7)}-01`);
    total += valor * cotasEm(ops, ticker, corte);
  }
  return total;
}

function diaAnterior(dia: string): string {
  return new Date(new Date(`${dia}T12:00:00Z`).getTime() - 86_400_000).toISOString().slice(0, 10);
}

/** Texto para o campo "Discriminação" da declaração (Bens e Direitos). */
export function discriminacao(p: { ticker: string; cotas: number; custo: number }, nome?: string, cnpj?: string | null, administrador?: string | null): string {
  const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });
  return [
    `${p.cotas.toLocaleString("pt-BR")} cotas do fundo ${p.ticker}${nome ? ` (${nome})` : ""}`,
    cnpj ? `CNPJ ${cnpj}` : "",
    administrador ? `administrado por ${administrador}` : "",
    `custo total de ${brl(p.custo)} (preço médio de ${brl(p.cotas ? p.custo / p.cotas : 0)})`,
  ]
    .filter(Boolean)
    .join(", ")
    .concat(".");
}

// ---------- Planilhas ----------

const TICKER = /^[A-Z]{4}1[1-3]$/;

/** "1.234,56", "R$ 9,85", "9.85" -> número */
export function numeroBR(s: string): number {
  const t = s.replace(/R\$|\s/g, "").trim();
  if (!t || t === "-") return NaN;
  if (t.includes(",")) return Number(t.replace(/\./g, "").replace(",", "."));
  return Number(t);
}

/** "18/12/2026" ou "2026-12-18" -> "2026-12-18" */
export function dataISO(s: string): string | null {
  const t = s.trim();
  let m = t.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  m = t.match(/^(\d{4})-(\d{2})-(\d{2})$/);
  return m ? t : null;
}

const semAcento = (s: string) =>
  s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

/**
 * Lê uma planilha de operações (CSV). Aceita:
 * - a exportada por este site: Data;Tipo;Ticker;Cotas;Preco;Taxas
 * - o extrato de negociação da Área do Investidor da B3, salvo como CSV:
 *   Data do Negócio, Tipo de Movimentação, Mercado, Prazo/Vencimento, Instituição, Código de Negociação, Quantidade, Preço, Valor
 */
export function lerCsvOperacoes(texto: string, novoId: () => string): { operacoes: Operacao[]; ignoradas: number } {
  const linhas = texto.replace(/^\uFEFF/, "").split(/\r?\n/).filter((l) => l.trim());
  if (linhas.length < 2) return { operacoes: [], ignoradas: 0 };
  const sep = linhas[0].includes(";") ? ";" : linhas[0].includes("\t") ? "\t" : ",";
  const dividir = (l: string) => l.split(sep).map((c) => c.replace(/^"|"$/g, "").trim());
  const cab = dividir(linhas[0]).map(semAcento);
  const col = (...nomes: string[]) => cab.findIndex((c) => nomes.some((n) => c === n || c.startsWith(n)));
  const iData = col("data do negocio", "data");
  const iTipo = col("tipo de movimentacao", "tipo", "compra/venda");
  const iTicker = col("codigo de negociacao", "ticker", "codigo", "ativo");
  const iCotas = col("quantidade", "cotas");
  const iPreco = col("preco");
  const iTaxas = col("taxas");
  if ([iData, iTipo, iTicker, iCotas, iPreco].some((i) => i < 0)) return { operacoes: [], ignoradas: linhas.length - 1 };

  const operacoes: Operacao[] = [];
  let ignoradas = 0;
  for (const l of linhas.slice(1)) {
    const c = dividir(l);
    const ticker = (c[iTicker] ?? "").toUpperCase().replace(/F$/, ""); // "MXRF11F" = mercado fracionário
    const data = dataISO(c[iData] ?? "");
    const tipoTxt = semAcento(c[iTipo] ?? "");
    const tipo: TipoOperacao | null = tipoTxt.startsWith("c") ? "compra" : tipoTxt.startsWith("v") ? "venda" : null;
    const cotas = numeroBR(c[iCotas] ?? "");
    const preco = numeroBR(c[iPreco] ?? "");
    const taxas = iTaxas >= 0 ? numeroBR(c[iTaxas] ?? "") : 0;
    if (!TICKER.test(ticker) || !data || !tipo || !Number.isInteger(cotas) || cotas <= 0 || !(preco > 0)) {
      ignoradas++;
      continue;
    }
    operacoes.push({ id: novoId(), ticker, tipo, data, cotas, preco, taxas: taxas > 0 ? taxas : 0 });
  }
  return { operacoes, ignoradas };
}

export function csvOperacoes(ops: Operacao[]): string {
  const n = (v: number) => String(Math.round(v * 100) / 100).replace(".", ",");
  return [
    "Data;Tipo;Ticker;Cotas;Preco;Taxas",
    ...ordenar(ops).map((o) => [o.data ? o.data.split("-").reverse().join("/") : "", o.tipo === "compra" ? "Compra" : "Venda", o.ticker, o.cotas, n(o.preco), n(o.taxas)].join(";")),
  ].join("\n");
}

/** Operação válida (usado também para ler backups). */
export function operacaoValida(o: unknown): o is Operacao {
  if (!o || typeof o !== "object") return false;
  const x = o as Record<string, unknown>;
  return (
    typeof x.id === "string" &&
    typeof x.ticker === "string" &&
    TICKER.test(x.ticker) &&
    (x.tipo === "compra" || x.tipo === "venda") &&
    typeof x.data === "string" &&
    (x.data === "" || /^\d{4}-\d{2}-\d{2}$/.test(x.data)) &&
    Number.isInteger(x.cotas) &&
    (x.cotas as number) > 0 &&
    typeof x.preco === "number" &&
    x.preco > 0 &&
    typeof x.taxas === "number" &&
    x.taxas >= 0
  );
}

export const novoIdOperacao = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 7)}`;
