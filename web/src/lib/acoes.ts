// Análise de ações e ETFs: transforma preço, dividendos e balanço em indicadores, motivos e uma indicação.
// Mesmas ideias dos FIIs (renda, preço, regularidade, solidez), com critérios usados para ações:
//  - Dividendos: DY de 12 meses, regularidade em 5 anos e preço-teto de Bazin (média de 3 anos / 6%).
//  - Preço: P/L, P/VP e o preço justo de Graham (raiz de 22,5 x LPA x VPA).
//  - Qualidade: ROE, lucro positivo e estável, dívida líquida sobre o patrimônio.
// Funções puras, testadas em acoes.test.ts.
import type { AtivoBolsa, CategoriaEtf } from "./bolsa";
import type { Motivo, TipoMotivo } from "./recomendacao";

export type Indicacao = "Comprar" | "Observar" | "Evitar";

export type IndicadoresAcao = {
  dy12m: number; // %
  dividendos12m: number; // R$ por papel
  anosPagando: number; // dos últimos 5 anos (janelas de 12 meses), em quantos pagou
  dyMedio3a: number; // % (média de 3 anos sobre o preço de hoje)
  precoTetoBazin: number | null; // média anual de 3 anos / 6%
  precoJustoGraham: number | null;
  lpa: number | null; // lucro por papel em 12 meses
  pl: number | null; // preço / lucro (null com prejuízo)
  pvp: number | null;
  roe: number | null; // %
  dividaPl: number | null; // dívida líquida / patrimônio (vezes); null em bancos e seguradoras
  payout: number | null; // % do lucro pago em dividendos
  prejuizo: boolean; // lucro dos últimos 12 meses negativo
  anosComPrejuizo: number;
  quedaLucro: number | null; // % do lucro de 12 meses contra o último ano fechado (negativo = caiu)
  variacao12m: number | null; // % do preço
  variacao5a: number | null;
  daMaxima: number | null; // % abaixo da maior cotação mensal dos últimos 12 meses
  mediaDoze: number | null; // média dos fechamentos dos últimos 12 meses
  dividendosDoBalanco: boolean; // o histórico do Yahoo estava incompleto: dividendos pelo caixa pago (CVM)
};

export const DY_BAZIN = 6;

const somaDesde = (lista: [string, number][], desde: string) => lista.filter(([d]) => d >= desde).reduce((s, [, v]) => s + v, 0);
const recuar = (hoje: Date, meses: number) => {
  const d = new Date(hoje);
  d.setUTCMonth(d.getUTCMonth() - meses);
  return d.toISOString().slice(0, 10);
};

/** Variação do preço de hoje contra o fechamento de N meses atrás (%). */
function variacao(precos: [string, number][], preco: number, meses: number, hoje: Date): number | null {
  const alvo = recuar(hoje, meses).slice(0, 7);
  // Aceita o primeiro mês do histórico se ele estiver a até 2 meses do alvo (5 anos de dados começam um mês depois)
  const antigo = [...precos].reverse().find(([m]) => m <= alvo) ?? (precos[0] && precos[0][0] <= recuar(hoje, meses - 2).slice(0, 7) ? precos[0] : undefined);
  return antigo && antigo[1] > 0 ? (preco / antigo[1] - 1) * 100 : null;
}

export function indicadores(a: AtivoBolsa, hoje: Date): IndicadoresAcao {
  let div12 = somaDesde(a.dividendos, recuar(hoje, 12));
  let div36 = somaDesde(a.dividendos, recuar(hoje, 36));
  let temHistorico3a = (a.precos[0]?.[0] ?? "9999") <= recuar(hoje, 34).slice(0, 7);
  // O Yahoo às vezes perde pagamentos. O balanço diz quanto a empresa pagou de fato (total ÷ ações):
  // se o Yahoo mostrar bem menos, vale o do balanço.
  let dividendosDoBalanco = false;
  const bal = a.balanco;
  if (bal?.acoes && bal.dividendos12m) {
    const porAcao = (v: number) => (v / bal.acoes!) * (bal.acoesPorPapel ?? 1);
    const cvm12 = porAcao(bal.dividendos12m);
    const anos = [cvm12, ...bal.dividendosAnuais.slice(-2).map(([, v]) => porAcao(v))];
    const cvmMedia = anos.reduce((s, v) => s + v, 0) / anos.length;
    if (div12 < cvm12 * 0.6) {
      div12 = cvm12;
      dividendosDoBalanco = true;
    }
    if (anos.length >= 3 && div36 / 3 < cvmMedia * 0.6) {
      div36 = cvmMedia * 3;
      temHistorico3a = true;
      dividendosDoBalanco = true;
    }
  }
  let anosPagando = 0;
  for (let i = 0; i < 5; i++) {
    const ini = recuar(hoje, 12 * (i + 1));
    const fim = recuar(hoje, 12 * i);
    if (a.dividendos.some(([d, v]) => d >= ini && d < fim && v > 0)) anosPagando++;
  }
  const b = a.balanco;
  const porPapel = b?.acoesPorPapel ?? 1;
  const lpa = b?.lucro12m != null && b.acoes ? (b.lucro12m / b.acoes) * porPapel : null;
  const vpa = b?.pl != null && b.acoes ? (b.pl / b.acoes) * porPapel : null;
  const ultimoAno = b?.lucrosAnuais.at(-1)?.[1];
  const doze = a.precos.slice(-12).map(([, v]) => v);
  return {
    dy12m: a.preco > 0 ? (div12 / a.preco) * 100 : 0,
    dividendos12m: div12,
    anosPagando,
    dyMedio3a: temHistorico3a && a.preco > 0 ? (div36 / 3 / a.preco) * 100 : 0,
    precoTetoBazin: temHistorico3a && div36 > 0 ? div36 / 3 / (DY_BAZIN / 100) : null,
    precoJustoGraham: lpa && vpa && lpa > 0 && vpa > 0 ? Math.sqrt(22.5 * lpa * vpa) : null,
    lpa,
    pl: lpa && lpa > 0 ? a.preco / lpa : null,
    pvp: vpa && vpa > 0 ? a.preco / vpa : null,
    roe: b?.lucro12m != null && b.pl && b.pl > 0 ? (b.lucro12m / b.pl) * 100 : null,
    dividaPl: b?.dividaLiquida != null && b.pl && b.pl > 0 ? b.dividaLiquida / b.pl : null,
    payout: lpa && lpa > 0 && div12 > 0 ? (div12 / lpa) * 100 : null,
    prejuizo: b?.lucro12m != null && b.lucro12m < 0,
    anosComPrejuizo: (b?.lucrosAnuais ?? []).filter(([, v]) => v < 0).length,
    quedaLucro: b?.lucro12m != null && ultimoAno && ultimoAno > 0 ? (b.lucro12m / ultimoAno - 1) * 100 : null,
    variacao12m: variacao(a.precos, a.preco, 12, hoje),
    variacao5a: variacao(a.precos, a.preco, 60, hoje),
    daMaxima: doze.length ? (1 - a.preco / Math.max(...doze, a.preco)) * 100 : null,
    mediaDoze: doze.length >= 6 ? doze.reduce((s, v) => s + v, 0) / doze.length : null,
    dividendosDoBalanco,
  };
}

const pct = (v: number, c = 1) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c })}%`;
const dec = (v: number, c = 1) => v.toLocaleString("pt-BR", { minimumFractionDigits: c, maximumFractionDigits: c });
const brl = (v: number) => v.toLocaleString("pt-BR", { style: "currency", currency: "BRL" });

export type AnaliseAcao = { ticker: string; ind: IndicadoresAcao; motivos: Motivo[]; indicacao: Indicacao; nota: number; bomMomento: boolean; precoAlvo: number | null };

export function analisarAcao(a: AtivoBolsa, hoje: Date): AnaliseAcao {
  const i = indicadores(a, hoje);
  const m: Motivo[] = [];
  const add = (tipo: TipoMotivo, texto: string) => m.push({ tipo, texto });

  // Balanço
  if (!a.balanco || a.balanco.lucro12m === null) add("info", "Sem balanço completo na CVM: análise só por preço e dividendos");
  else {
    if (i.prejuizo) add("grave", "Teve prejuízo nos últimos 12 meses");
    else if (i.quedaLucro !== null && i.quedaLucro <= -40) add("atencao", `Lucro dos últimos 12 meses ${pct(Math.abs(i.quedaLucro), 0)} menor que o do último ano`);
    if (i.anosComPrejuizo > 0 && !i.prejuizo) add("atencao", "Teve prejuízo em um dos últimos anos");
    if (i.roe !== null) {
      if (i.roe >= 15) add("positivo", `Empresa rentável: ROE de ${pct(i.roe, 0)}`);
      else if (i.roe < 8 && i.roe >= 0) add("atencao", `Rentabilidade baixa: ROE de ${pct(i.roe, 0)}`);
    }
    if (i.pl !== null) {
      if (i.pl < 4) add("info", `P/L de ${dec(i.pl)}: muito barato, confira se o lucro não foi pontual`);
      else if (i.pl <= 12) add("positivo", `Preço baixo em relação ao lucro: P/L de ${dec(i.pl)}`);
      else if (i.pl > 25) add("atencao", `Caro em relação ao lucro: P/L de ${dec(i.pl)}`);
    }
    if (i.pvp !== null) {
      if (i.pvp < 1) add("positivo", `Negociada abaixo do patrimônio: P/VP de ${dec(i.pvp, 2)}`);
      else if (i.pvp > 5) add("atencao", `P/VP de ${dec(i.pvp)}: você paga muito acima do patrimônio`);
    }
    if (i.dividaPl !== null) {
      if (i.dividaPl > 2) add("grave", `Dívida muito alta: a dívida líquida é ${dec(i.dividaPl)} vezes o patrimônio`);
      else if (i.dividaPl > 1) add("atencao", `Dívida alta: a dívida líquida é ${dec(i.dividaPl)} vezes o patrimônio`);
      else if (i.dividaPl <= 0.3) add("positivo", i.dividaPl <= 0 ? "Tem mais caixa do que dívida" : "Pouca dívida");
    }
  }

  // Dividendos
  if (i.dy12m > 15) add("atencao", `DY de ${pct(i.dy12m)} em 12 meses: provavelmente teve um pagamento extraordinário`);
  else if (i.dy12m >= DY_BAZIN) add("positivo", `Paga bons dividendos: ${pct(i.dy12m)} em 12 meses`);
  else if (i.dy12m > 0 && i.dy12m < 2) add("info", `Paga poucos dividendos (${pct(i.dy12m)} em 12 meses)`);
  else if (i.dy12m === 0) add("info", "Não pagou dividendos nos últimos 12 meses");
  if (i.anosPagando === 5) add("positivo", "Pagou dividendos em todos os últimos 5 anos");
  else if (i.anosPagando > 0 && i.anosPagando < 3) add("atencao", `Pagou dividendos em só ${i.anosPagando} dos últimos 5 anos`);
  if (i.dividendosDoBalanco) add("info", "Dividendos calculados pelo total pago informado no balanço (o histórico por pagamento estava incompleto)");
  if (i.payout !== null && i.payout > 100) add("atencao", `Pagou mais dividendos (${pct(i.payout, 0)} do lucro) do que lucrou`);

  // Liquidez e preço
  if (a.volume !== null && a.volume < 5e6) add("atencao", "Pouco negociada: pode ser difícil vender rápido");
  if (i.variacao12m !== null && i.variacao12m <= -30) add("info", `Caiu ${pct(Math.abs(i.variacao12m), 0)} em 12 meses: entenda o motivo antes de comprar`);

  const graves = m.filter((x) => x.tipo === "grave").length;
  const atencoes = m.filter((x) => x.tipo === "atencao").length;
  const positivos = m.filter((x) => x.tipo === "positivo").length;
  const nota = Math.max(0, Math.min(100, Math.round(50 + positivos * 8 - atencoes * 10 - graves * 30)));
  const indicacao: Indicacao = graves > 0 || nota < 40 ? "Evitar" : positivos >= 3 && atencoes <= 1 && nota >= 65 ? "Comprar" : "Observar";
  // Preço-alvo prudente: o menor entre o preço-teto de Bazin (quem paga dividendos quase todo ano) e o preço justo de Graham
  const alvos = [i.anosPagando >= 4 ? i.precoTetoBazin : null, i.precoJustoGraham].filter((v): v is number => v !== null && v > 0);
  const precoAlvo = alvos.length ? Math.min(...alvos) : null;
  // Queda forte em 12 meses: o mercado pode saber de algo que o último balanço ainda não mostra
  const bomMomento = indicacao === "Comprar" && precoAlvo !== null && a.preco <= precoAlvo && !(i.variacao12m !== null && i.variacao12m <= -30);
  if (precoAlvo !== null) {
    if (a.preco <= precoAlvo) add("positivo", `Preço abaixo do preço-alvo de ${brl(precoAlvo)}`);
    else add("info", `Preço acima do preço-alvo de ${brl(precoAlvo)}`);
  }
  const ordem: Record<TipoMotivo, number> = { grave: 0, atencao: 1, positivo: 2, info: 3 };
  m.sort((x, y) => ordem[x.tipo] - ordem[y.tipo]);
  return { ticker: a.ticker, ind: i, motivos: m, indicacao, nota: indicacao === "Evitar" ? Math.min(nota, 39) : indicacao === "Observar" ? Math.min(nota, 64) : nota, bomMomento, precoAlvo };
}

// ---------- ETFs ----------

export type AnaliseEtf = {
  ticker: string;
  categoria: CategoriaEtf;
  retorno12m: number | null;
  retorno3a: number | null; // % acumulado
  retorno5a: number | null;
  volatilidade: number | null; // % ao ano
  meses: number; // meses de histórico
  dy12m: number;
  abaixoDaMedia: number | null; // % do preço abaixo da média de 12 meses (negativo = acima)
  motivos: Motivo[];
  indicado: boolean; // o principal da categoria
};

export const PARA_QUE_SERVE: Record<CategoriaEtf, string> = {
  "Ações Brasil": "Compra de uma vez as principais ações da bolsa brasileira. É o jeito mais simples de investir em ações sem escolher empresa.",
  Dividendos: "Reúne as empresas que mais pagam dividendos. Bom para quem quer renda com ações, sem escolher uma por uma.",
  Exterior: "Investe em bolsas de fora (EUA e outros) em reais. Protege do dólar e diversifica para além do Brasil.",
  "Renda fixa": "Títulos públicos dentro de um ETF. Menos risco que ações; o preço sobe quando os juros caem.",
  Cripto: "Bitcoin e outras criptomoedas pela bolsa. Muito arriscado: pode cair mais de 50% em pouco tempo. Use só uma parte pequena.",
  Ouro: "Acompanha o preço do ouro. Costuma subir em crises: serve de proteção, não de renda.",
  Imobiliário: "Uma cesta de fundos imobiliários (o índice IFIX) em uma cota só.",
  Outros: "ETF com estratégia própria. Leia o regulamento no site da gestora para saber o que ele compra antes de investir.",
};

function desvio(v: number[]) {
  const m = v.reduce((s, x) => s + x, 0) / v.length;
  return Math.sqrt(v.reduce((s, x) => s + (x - m) ** 2, 0) / (v.length - 1));
}

export function analisarEtfs(etfs: AtivoBolsa[], hoje: Date): AnaliseEtf[] {
  const base = etfs.map((a): Omit<AnaliseEtf, "indicado" | "motivos"> & { motivos: Motivo[]; volume: number } => {
    const p = a.precos;
    const rets = p.slice(-37).flatMap(([, v], k, arr) => (k > 0 && arr[k - 1][1] > 0 ? [v / arr[k - 1][1] - 1] : []));
    const doze = p.slice(-12).map(([, v]) => v);
    const media = doze.length >= 6 ? doze.reduce((s, v) => s + v, 0) / doze.length : null;
    const categoria = a.setor as CategoriaEtf;
    const dy12m = a.preco > 0 ? (somaDesde(a.dividendos, recuar(hoje, 12)) / a.preco) * 100 : 0;
    const r = {
      ticker: a.ticker,
      categoria,
      retorno12m: variacao(p, a.preco, 12, hoje),
      retorno3a: variacao(p, a.preco, 36, hoje),
      retorno5a: variacao(p, a.preco, 60, hoje),
      volatilidade: rets.length >= 12 ? desvio(rets) * Math.sqrt(12) * 100 : null,
      meses: p.length,
      dy12m,
      abaixoDaMedia: media ? (1 - a.preco / media) * 100 : null,
      motivos: [] as Motivo[],
      volume: a.volume ?? 0,
    };
    const add = (tipo: TipoMotivo, texto: string) => r.motivos.push({ tipo, texto });
    if (r.volume < 1e6) add("atencao", "Pouco negociado: pode ser difícil vender pelo preço justo");
    else if (r.volume >= 20e6) add("positivo", "Muito negociado: compra e vende fácil");
    if (r.meses < 24) add("atencao", "Pouco histórico: menos de 2 anos na bolsa");
    if (categoria === "Cripto") add("atencao", "Risco muito alto: criptomoedas oscilam demais");
    if (dy12m > 0) add("info", `Distribui rendimentos: ${pct(dy12m)} em 12 meses`);
    if (r.volatilidade !== null && r.volatilidade > 40 && categoria !== "Cripto") add("atencao", `Oscila muito: volatilidade de ${pct(r.volatilidade, 0)} ao ano`);
    return r;
  });
  // O indicado da categoria: o mais negociado com pelo menos 3 anos de histórico e sem ponto de atenção
  const indicados = new Set<string>();
  for (const cat of new Set(base.map((b) => b.categoria))) {
    const melhor = base
      .filter((b) => b.categoria === cat && b.meses >= 36 && !b.motivos.some((m) => m.tipo === "atencao" && !m.texto.startsWith("Risco muito alto")))
      .sort((x, y) => y.volume - x.volume)[0];
    if (melhor) indicados.add(melhor.ticker);
  }
  return base.map(({ volume: _v, ...b }) => (void _v, { ...b, indicado: indicados.has(b.ticker) }));
}

/** Leitura do momento de um ETF pelo preço contra a média de 12 meses (não vale para renda fixa e cripto). */
export function momentoEtf(e: AnaliseEtf): { texto: string; bom: boolean } | null {
  if (e.abaixoDaMedia === null || e.categoria === "Renda fixa" || e.categoria === "Cripto") return null;
  if (e.abaixoDaMedia >= 5) return { texto: `${pct(e.abaixoDaMedia, 0)} abaixo da média de 12 meses: preço mais em conta que o normal`, bom: true };
  if (e.abaixoDaMedia <= -10) return { texto: `${pct(Math.abs(e.abaixoDaMedia), 0)} acima da média de 12 meses: subiu bastante, compre aos poucos`, bom: false };
  return { texto: "Perto da média de 12 meses: preço normal", bom: false };
}
