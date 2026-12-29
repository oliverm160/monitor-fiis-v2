// Alertas de oportunidade: regras que você cria e avisos automáticos dos fundos da carteira.
// Usado pelo site e pelo robô do Telegram (scripts/alertas.mts). Funções puras, testadas em alertas.test.ts.

export type TipoRegra = "pvpAbaixo" | "precoAbaixo" | "precoAcima" | "dyAcima";

export type Regra = { id: string; ticker: string; tipo: TipoRegra; valor: number };

export const TIPOS: Record<TipoRegra, { rotulo: string; unidade: "R$" | "%" | "" }> = {
  pvpAbaixo: { rotulo: "P/VP abaixo de", unidade: "" },
  precoAbaixo: { rotulo: "Cotação abaixo de", unidade: "R$" },
  precoAcima: { rotulo: "Cotação acima de", unidade: "R$" },
  dyAcima: { rotulo: "DY 12 meses acima de", unidade: "%" },
};

/** O que os alertas precisam saber de cada fundo. */
export type DadosAlerta = { ticker: string; preco: number; pvp: number; dy12m: number; proventos: [string, number][]; oficial: boolean };

export type Alerta = { chave: string; ticker: string; texto: string; origem: "regra" | "carteira"; regraId?: string };

const num = (v: number, casas = 2) => v.toLocaleString("pt-BR", { minimumFractionDigits: casas, maximumFractionDigits: casas });
const brl = (v: number) => `R$ ${num(v)}`;

export function descreverRegra(r: Pick<Regra, "ticker" | "tipo" | "valor">): string {
  const t = TIPOS[r.tipo];
  const valor = t.unidade === "R$" ? brl(r.valor) : t.unidade === "%" ? `${num(r.valor, 1)}%` : num(r.valor);
  return `${r.ticker}: ${t.rotulo} ${valor}`;
}

/** Regras que estão valendo agora. */
export function avaliarRegras(regras: Regra[], dados: Map<string, DadosAlerta>): Alerta[] {
  return regras.flatMap((r): Alerta[] => {
    const d = dados.get(r.ticker);
    if (!d) return [];
    const bateu =
      r.tipo === "pvpAbaixo"
        ? d.pvp > 0 && d.pvp < r.valor
        : r.tipo === "precoAbaixo"
          ? d.preco < r.valor
          : r.tipo === "precoAcima"
            ? d.preco > r.valor
            : d.dy12m > r.valor;
    if (!bateu) return [];
    const agora =
      r.tipo === "pvpAbaixo" ? `P/VP ${num(d.pvp)}` : r.tipo === "dyAcima" ? `DY 12 meses de ${num(d.dy12m, 1)}%` : `cotação ${brl(d.preco)}`;
    return [{ chave: `regra:${r.id}`, ticker: r.ticker, origem: "regra", regraId: r.id, texto: `${descreverRegra(r)} → agora ${agora}.` }];
  });
}

/**
 * Avisos automáticos para os fundos da carteira (só com proventos oficiais, que têm data certa):
 * - último provento 15% ou mais abaixo da mediana dos 5 anteriores;
 * - nenhum provento anunciado há mais de 40 dias, para quem paga todo mês.
 */
export function alertasCarteira(tickers: string[], dados: Map<string, DadosAlerta>, hoje: string): Alerta[] {
  const saida: Alerta[] = [];
  for (const t of tickers) {
    const d = dados.get(t);
    if (!d?.oficial || d.proventos.length < 6) continue;
    const lista = d.proventos.filter(([, v]) => v > 0);
    const [dataUlt, ultimo] = lista.at(-1)!;
    const anteriores = lista
      .slice(-6, -1)
      .map(([, v]) => v)
      .sort((a, b) => a - b);
    const mediana = anteriores[Math.floor(anteriores.length / 2)];
    if (mediana > 0 && ultimo <= mediana * 0.85) {
      const queda = Math.round((1 - ultimo / mediana) * 100);
      saida.push({
        chave: `corte:${t}:${dataUlt}`,
        ticker: t,
        origem: "carteira",
        texto: `${t} pagou ${brl(ultimo)} por cota (data ex ${dataUlt.split("-").reverse().join("/")}), ${queda}% abaixo do normal (${brl(mediana)}).`,
      });
    }
    const mensal = new Set(lista.slice(-6).map(([dt]) => dt.slice(0, 7))).size >= 5;
    const dias = (new Date(`${hoje}T12:00:00Z`).getTime() - new Date(`${dataUlt}T12:00:00Z`).getTime()) / 86_400_000;
    if (mensal && dias > 40) {
      saida.push({
        chave: `parou:${t}:${dataUlt}`,
        ticker: t,
        origem: "carteira",
        texto: `${t} costuma pagar todo mês, mas não anuncia provento há ${Math.floor(dias)} dias. Confira os avisos do fundo.`,
      });
    }
  }
  return saida;
}

/** Alertas que não estavam na última verificação (o robô só manda mensagem do que é novo). */
export function novos(atuais: Alerta[], anteriores: string[]): Alerta[] {
  const vistos = new Set(anteriores);
  return atuais.filter((a) => !vistos.has(a.chave));
}

// ---------- Configuração do robô (variável ALERTAS no GitHub) ----------

export type ConfigRobo = { regras: Regra[]; carteira: string[] };

/** Texto para colar na variável ALERTAS do GitHub: regras e só os códigos da carteira (sem quantidades). */
export function exportarConfig(c: ConfigRobo): string {
  return JSON.stringify({ r: c.regras.map((r) => [r.ticker, r.tipo, r.valor]), c: c.carteira });
}

export function lerConfig(texto: string | undefined): ConfigRobo | null {
  if (!texto?.trim()) return null;
  try {
    const j = JSON.parse(texto) as { r?: unknown[]; c?: unknown[] };
    const regras = (j.r ?? []).flatMap((x, i): Regra[] => {
      if (!Array.isArray(x)) return [];
      const [ticker, tipo, valor] = x as [unknown, unknown, unknown];
      return typeof ticker === "string" && typeof tipo === "string" && tipo in TIPOS && typeof valor === "number"
        ? [{ id: `r${i}`, ticker, tipo: tipo as TipoRegra, valor }]
        : [];
    });
    const carteira = (j.c ?? []).filter((t): t is string => typeof t === "string");
    return { regras, carteira };
  } catch {
    return null;
  }
}

/** Mensagem do Telegram (texto simples). */
export function mensagemTelegram(alertas: Alerta[], linkSite: string): string {
  const linhas = alertas.map((a) => `• ${a.texto}`);
  return [`🔔 Monitor de FIIs: ${alertas.length === 1 ? "1 alerta novo" : `${alertas.length} alertas novos`}`, "", ...linhas, "", linkSite].join("\n");
}
