// Motor de recomendações: transforma os números de cada fundo em uma ação
// (Comprar / Observar / Evitar para quem não está na carteira; Aumentar / Manter / Revisar
// para quem está) e explica o porquê. Funções puras, testadas em recomendacao.test.ts.
//
// Critérios usados por analistas de FIIs:
//  1. Renda: DY dos últimos 12 meses comparado ao mínimo que você quer receber.
//  2. Preço: P/VP (quanto se paga por R$ 1 de patrimônio). Desconto moderado é bom;
//     desconto exagerado costuma esconder problema.
//  3. Regularidade: pagou todos os meses, sem quedas fortes nem grandes oscilações.
//  4. Patrimônio: o VP por cota se manteve ou cresceu em 12 meses.
//  5. Porte e liquidez: patrimônio líquido e número de cotistas.
//  6. Carteira: não concentrar demais em um fundo ou em um setor.
//  7. Imóveis e dívidas: vacância, inadimplência (informe trimestral) e obrigações em % do patrimônio.

export type DadosFundo = {
  ticker: string;
  setor: string;
  score: number; // calcularScore (0 a 100)
  pvp: number; // 0 = sem VP
  dy12m: number;
  mesesPagos: number;
  tendencia: number; // % dos últimos 6 meses contra os 6 anteriores
  cv: number; // variação dos proventos (desvio / média)
  extraordinario: boolean;
  patrimonio: number | null; // R$
  cotistas: number | null;
  vpVar12m: number | null; // % de variação do VP por cota em 12 meses
  informeAtrasado: boolean;
  vacancia?: number | null; // % dos imóveis vagos
  inadimplencia?: number | null; // % do aluguel não pago
  dividaPct?: number | null; // dívidas e obrigações em % do patrimônio
};

export type ContextoCarteira = {
  naCarteira: boolean;
  pesoFundoPct: number; // peso do fundo na carteira (0 se não tem)
  pesoSetorPct: number; // peso do setor do fundo na carteira
  carteiraVazia: boolean;
};

export type Criterios = {
  dyMinimo: number; // % ao ano que você quer receber
  pesoMaxFundo: number; // % máximo da carteira em um único fundo
  pesoMaxSetor: number; // % máximo da carteira em um único setor
};

export const CRITERIOS_PADRAO: Criterios = { dyMinimo: 10, pesoMaxFundo: 20, pesoMaxSetor: 35 };

export type TipoMotivo = "positivo" | "atencao" | "grave" | "info";
export type Motivo = { tipo: TipoMotivo; texto: string };
export type Acao = "Comprar" | "Observar" | "Evitar" | "Aumentar" | "Manter" | "Revisar";
export type Recomendacao = { ticker: string; setor: string; acao: Acao; nota: number; motivos: Motivo[] };

const pct = (v: number, casas = 1) => `${v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas })}%`;
const dec = (v: number) => v.toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 });
function reais(v: number): string {
  if (v >= 1e9) return `R$ ${(v / 1e9).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} bi`;
  return `R$ ${Math.round(v / 1e6).toLocaleString("pt-BR")} mi`;
}
const milhares = (v: number) =>
  v >= 1_000_000
    ? `${(v / 1_000_000).toLocaleString("pt-BR", { maximumFractionDigits: 1 })} ${v < 2_000_000 ? "milhão" : "milhões"} de`
    : v >= 1000 ? `${Math.round(v / 1000).toLocaleString("pt-BR")} mil` : String(v);

/** Analisa a qualidade do fundo, sem olhar a carteira. */
export function motivosDoFundo(f: DadosFundo, c: Criterios = CRITERIOS_PADRAO): Motivo[] {
  const m: Motivo[] = [];
  const add = (tipo: TipoMotivo, texto: string) => m.push({ tipo, texto });

  // Dados
  if (f.pvp <= 0) add("grave", "Sem valor patrimonial da CVM: não dá para avaliar o preço");
  else if (f.informeAtrasado) add("grave", "Fundo não entrega o informe à CVM há mais de 3 meses");

  // 1. Renda (compara com 1 casa decimal, como aparece na tela)
  const dy = Math.round(f.dy12m * 10) / 10;
  if (f.dy12m > 16) add("atencao", `DY de ${pct(f.dy12m)} é alto demais para durar: confira se é recorrente`);
  else if (dy >= c.dyMinimo) add("positivo", `Paga ${pct(f.dy12m)} ao ano, acima do seu mínimo de ${pct(c.dyMinimo, 0)}`);
  else if (f.dy12m > 0) add("atencao", `Paga ${pct(f.dy12m)} ao ano, abaixo do seu mínimo de ${pct(c.dyMinimo, 0)}`);

  // 2. Preço
  if (f.pvp > 0) {
    if (f.pvp < 0.3) add("grave", `Preço e valor patrimonial não batem (P/VP de ${dec(f.pvp)}): provável desdobramento de cotas recente ou fundo em crise. Confira antes`);
    else if (f.pvp < 0.65) add("grave", `P/VP de ${dec(f.pvp)}: desconto tão grande costuma indicar problema sério (vacância, calote ou dívida)`);
    else if (f.pvp < 0.75) add("atencao", `P/VP de ${dec(f.pvp)}: desconto grande, leia o relatório gerencial antes`);
    else if (f.pvp < 0.95) add("positivo", `Negociado com desconto: P/VP de ${dec(f.pvp)}`);
    else if (f.pvp <= 1.05) add("positivo", `Preço justo: P/VP de ${dec(f.pvp)}`);
    else if (f.pvp > 1.1) add("atencao", `Caro: P/VP de ${dec(f.pvp)}, você paga ágio sobre o patrimônio`);
  }

  // 3. Regularidade
  if (f.mesesPagos < 9) add("grave", `Pagou proventos em só ${f.mesesPagos} dos últimos 12 meses`);
  else if (f.mesesPagos < 12) add("atencao", `Deixou de pagar em ${12 - f.mesesPagos} dos últimos 12 meses`);
  else add("positivo", "Pagou proventos nos 12 meses");
  if (f.tendencia <= -25) add("grave", `Proventos caíram ${pct(Math.abs(f.tendencia), 0)} nos últimos 6 meses`);
  else if (f.tendencia <= -10) add("atencao", `Proventos caindo: ${pct(f.tendencia, 0)} nos últimos 6 meses`);
  else if (f.tendencia >= 5) add("positivo", `Proventos subindo: +${pct(f.tendencia, 0)} nos últimos 6 meses`);
  if (f.mesesPagos >= 9) {
    if (f.cv > 0.35) add("atencao", "Proventos muito irregulares de um mês para outro");
    else if (f.cv <= 0.1 && f.tendencia > -10) add("positivo", "Proventos estáveis mês a mês");
  }
  if (f.extraordinario) add("info", "Teve uma distribuição extraordinária, que não entrou no cálculo do DY");

  // 4. Patrimônio
  if (f.vpVar12m !== null) {
    if (f.vpVar12m <= -10) add("grave", `Patrimônio por cota encolheu ${pct(Math.abs(f.vpVar12m))} em 12 meses`);
    else if (f.vpVar12m <= -5) add("atencao", `Patrimônio por cota caiu ${pct(Math.abs(f.vpVar12m))} em 12 meses`);
    else if (f.vpVar12m >= 0) add("positivo", `Patrimônio por cota preservado (+${pct(f.vpVar12m)} em 12 meses)`);
  }

  // 5. Porte e liquidez
  if (f.patrimonio !== null && f.patrimonio > 0) {
    if (f.patrimonio < 300e6) add("grave", `Fundo pequeno (${reais(f.patrimonio)}): mais risco e difícil de vender`);
    else if (f.patrimonio < 1e9) add("atencao", `Fundo de porte médio (${reais(f.patrimonio)})`);
  }
  if (f.cotistas !== null && f.cotistas < 50_000) add("atencao", `Só ${milhares(f.cotistas)} cotistas: pode ser difícil vender rápido`);
  if (f.patrimonio !== null && f.patrimonio >= 1e9 && f.cotistas !== null && f.cotistas >= 100_000)
    add("positivo", `Fundo grande e líquido (${reais(f.patrimonio)}, ${milhares(f.cotistas)} cotistas)`);

  // 7. Imóveis e dívidas
  if (f.vacancia != null) {
    if (f.vacancia >= 30) add("grave", `Vacância de ${pct(f.vacancia)}: boa parte dos imóveis está vazia e sem render aluguel`);
    else if (f.vacancia >= 15) add("atencao", `Vacância de ${pct(f.vacancia)}: muitos imóveis vagos`);
    else if (f.vacancia <= 5) add("positivo", `Imóveis quase todos alugados (vacância de ${pct(f.vacancia)})`);
  }
  if (f.inadimplencia != null) {
    if (f.inadimplencia >= 10) add("grave", `Inadimplência de ${pct(f.inadimplencia)}: inquilinos deixando de pagar`);
    else if (f.inadimplencia >= 5) add("atencao", `Inadimplência de ${pct(f.inadimplencia)} dos aluguéis`);
  }
  if (f.dividaPct != null) {
    if (f.dividaPct >= 80) add("grave", `Dívidas e obrigações de ${pct(f.dividaPct, 0)} do patrimônio: endividamento muito alto`);
    else if (f.dividaPct >= 40) add("atencao", `Dívidas e obrigações de ${pct(f.dividaPct, 0)} do patrimônio: parte do aluguel vai para pagar parcelas`);
  }

  return m;
}

/** Junta a qualidade do fundo com a situação da sua carteira e decide a ação. */
export function recomendar(f: DadosFundo, cart: ContextoCarteira, c: Criterios = CRITERIOS_PADRAO): Recomendacao {
  const motivos = motivosDoFundo(f, c);
  const graves = motivos.filter((x) => x.tipo === "grave").length;
  const atencoes = motivos.filter((x) => x.tipo === "atencao").length;
  // Para entrar como compra: paga pelo menos o seu mínimo e tem no máximo 1 ponto de atenção
  const rendaOk = Math.round(f.dy12m * 10) / 10 >= c.dyMinimo;
  const solido = rendaOk && atencoes <= 1;

  // 6. Carteira
  const fundoCheio = cart.naCarteira && cart.pesoFundoPct > c.pesoMaxFundo;
  const setorCheio = cart.pesoSetorPct > c.pesoMaxSetor;
  let ajusteCarteira = 0;
  if (fundoCheio) motivos.push({ tipo: "atencao", texto: `Já é ${pct(cart.pesoFundoPct, 0)} da sua carteira (limite: ${pct(c.pesoMaxFundo, 0)})` });
  if (setorCheio) {
    motivos.push({ tipo: "atencao", texto: `${f.setor} já é ${pct(cart.pesoSetorPct, 0)} da sua carteira (limite: ${pct(c.pesoMaxSetor, 0)})` });
    ajusteCarteira -= 10;
  } else if (!cart.carteiraVazia && !cart.naCarteira && cart.pesoSetorPct === 0) {
    motivos.push({ tipo: "positivo", texto: `Diversifica: você ainda não tem fundos de ${f.setor}` });
    ajusteCarteira += 5;
  }

  // O score já conta renda, preço e regularidade; aqui só descontam os alertas e entra a diversificação
  const bruta = Math.round(Math.min(Math.max(f.score - atencoes * 8 - graves * 25 + ajusteCarteira, 0), 100));

  let acao: Acao;
  if (cart.naCarteira) {
    if (graves > 0 || bruta < 40) acao = "Revisar";
    else if (bruta >= 65 && solido && !fundoCheio && !setorCheio) acao = "Aumentar";
    else acao = "Manter";
  } else if (graves > 0) acao = "Evitar";
  else if (bruta >= 65 && solido && !setorCheio) acao = "Comprar";
  else if (bruta >= 45) acao = "Observar";
  else acao = "Evitar";
  // A nota acompanha a decisão: um fundo barrado por uma regra não fica com nota maior que um recomendado
  const nota = acao === "Evitar" || acao === "Revisar" ? Math.min(bruta, 39) : acao === "Observar" || acao === "Manter" ? Math.min(bruta, 64) : bruta;

  const ordem: Record<TipoMotivo, number> = { grave: 0, atencao: 1, positivo: 2, info: 3 };
  motivos.sort((a, b) => ordem[a.tipo] - ordem[b.tipo]);
  return { ticker: f.ticker, setor: f.setor, acao, nota, motivos };
}

/**
 * Os melhores para o próximo aporte: só "Comprar" e "Aumentar", da maior nota para a menor,
 * com no máximo 2 fundos do mesmo setor.
 */
export function melhoresParaAporte(recs: Recomendacao[], limite = 5): Recomendacao[] {
  const porSetor = new Map<string, number>();
  return recs
    .filter((r) => r.acao === "Comprar" || r.acao === "Aumentar")
    .sort((a, b) => b.nota - a.nota)
    .filter((r) => {
      const n = porSetor.get(r.setor) ?? 0;
      if (n >= 2) return false;
      porSetor.set(r.setor, n + 1);
      return true;
    })
    .slice(0, limite);
}
