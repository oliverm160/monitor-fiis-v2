// Backup de tudo o que o site guarda no navegador (carteira, critérios e meta de renda),
// em arquivo ou em um link para abrir em outro aparelho. Funções puras, testadas em backup.test.ts.
// O link leva os dados depois do "#", parte que o navegador nunca envia ao servidor.
import { consolidar, operacaoValida, type Operacao } from "./operacoes";

export type PosicaoBackup = { ticker: string; cotas: number; precoMedio: number };

export type Backup = {
  versao: 1;
  criadoEm: string;
  carteira: PosicaoBackup[];
  operacoes?: Operacao[];
  alertas?: { id: string; ticker: string; tipo: string; valor: number }[];
  criterios?: Record<string, number>;
  plano?: { meta: number; aporte: number; reinvestir: boolean };
};

/** Chaves do localStorage que entram no backup. */
export const CHAVES = {
  carteira: "monitor-fiis:carteira",
  operacoes: "monitor-fiis:operacoes",
  alertas: "monitor-fiis:alertas",
  criterios: "monitor-fiis:criterios",
  plano: "monitor-fiis:plano-renda",
  ultimoBackup: "monitor-fiis:ultimo-backup",
} as const;

const TICKER = /^[A-Z]{4}1[1-3]$/;

function posicaoValida(p: unknown): p is PosicaoBackup {
  if (!p || typeof p !== "object") return false;
  const { ticker, cotas, precoMedio } = p as Record<string, unknown>;
  return typeof ticker === "string" && TICKER.test(ticker) && Number.isInteger(cotas) && (cotas as number) > 0 && typeof precoMedio === "number" && precoMedio > 0;
}

function numeros(o: unknown): Record<string, number> | undefined {
  if (!o || typeof o !== "object") return undefined;
  const r = Object.fromEntries(Object.entries(o as Record<string, unknown>).filter(([, v]) => typeof v === "number" && Number.isFinite(v))) as Record<string, number>;
  return Object.keys(r).length ? r : undefined;
}

export function montarBackup(dados: Omit<Backup, "versao" | "criadoEm">, agora = new Date()): Backup {
  return { versao: 1, criadoEm: agora.toISOString(), ...dados };
}

/** Valida um backup lido de arquivo ou de link. Ignora posições inválidas. */
export function lerBackup(texto: string): { ok: true; backup: Backup; ignoradas: number } | { ok: false; erro: string } {
  let bruto: unknown;
  try {
    bruto = JSON.parse(texto);
  } catch {
    return { ok: false, erro: "O arquivo não é um backup do Monitor de FIIs." };
  }
  if (!bruto || typeof bruto !== "object" || !Array.isArray((bruto as Backup).carteira))
    return { ok: false, erro: "O arquivo não é um backup do Monitor de FIIs." };
  const b = bruto as Record<string, unknown>;
  const lista = b.carteira as unknown[];
  const carteira = lista.filter(posicaoValida).map((p) => ({ ticker: p.ticker, cotas: p.cotas, precoMedio: p.precoMedio }));
  const plano = b.plano as Backup["plano"] | undefined;
  const planoOk =
    plano && typeof plano.meta === "number" && typeof plano.aporte === "number" && typeof plano.reinvestir === "boolean"
      ? { meta: plano.meta, aporte: plano.aporte, reinvestir: plano.reinvestir }
      : undefined;
  const alertas = (Array.isArray(b.alertas) ? (b.alertas as Record<string, unknown>[]) : []).flatMap((a) =>
    a && typeof a.id === "string" && typeof a.ticker === "string" && TICKER.test(a.ticker) && typeof a.tipo === "string" && typeof a.valor === "number"
      ? [{ id: a.id, ticker: a.ticker, tipo: a.tipo, valor: a.valor }]
      : [],
  );
  const listaOps = Array.isArray(b.operacoes) ? (b.operacoes as unknown[]) : [];
  const operacoes = listaOps.filter(operacaoValida).map(({ id, ticker, tipo, data, cotas, preco, taxas }) => ({ id, ticker, tipo, data, cotas, preco, taxas }));
  return {
    ok: true,
    ignoradas: lista.length - carteira.length + listaOps.length - operacoes.length,
    backup: {
      versao: 1,
      criadoEm: typeof b.criadoEm === "string" ? b.criadoEm : new Date(0).toISOString(),
      carteira,
      ...(operacoes.length ? { operacoes } : {}),
      ...(alertas.length ? { alertas } : {}),
      criterios: numeros(b.criterios),
      plano: planoOk,
    },
  };
}

// ---------- Link ----------
// Formato compacto: carteira como "TICKER:cotas:preço" separados por "_" (cabe em mensagem de WhatsApp).
// Operações: "TICKER:c|v:AAAAMMDD:cotas:preço:taxas" separadas por "_".

function base64url(texto: string): string {
  const bytes = new TextEncoder().encode(texto);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function deBase64url(s: string): string {
  const bin = atob(s.replace(/-/g, "+").replace(/_/g, "/"));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function codificarParaLink(b: Backup): string {
  const compacto = {
    c: b.carteira.map((p) => `${p.ticker}:${p.cotas}:${Math.round(p.precoMedio * 100) / 100}`).join("_"),
    ...(b.operacoes?.length
      ? {
          o: b.operacoes
            .map((o) => [o.ticker, o.tipo === "compra" ? "c" : "v", o.data.replace(/-/g, ""), o.cotas, Math.round(o.preco * 100) / 100, Math.round(o.taxas * 100) / 100].join(":"))
            .join("_"),
        }
      : {}),
    ...(b.criterios ? { k: b.criterios } : {}),
    ...(b.plano ? { p: [b.plano.meta, b.plano.aporte, b.plano.reinvestir ? 1 : 0] } : {}),
  };
  return base64url(JSON.stringify(compacto));
}

export function decodificarLink(codigo: string): ReturnType<typeof lerBackup> {
  try {
    const c = JSON.parse(deBase64url(codigo)) as { c?: string; o?: string; k?: unknown; p?: [number, number, number] };
    const carteira = (c.c ?? "")
      .split("_")
      .filter(Boolean)
      .map((s) => {
        const [ticker, cotas, preco] = s.split(":");
        return { ticker, cotas: Number(cotas), precoMedio: Number(preco) };
      });
    const plano = Array.isArray(c.p) && c.p.length === 3 ? { meta: c.p[0], aporte: c.p[1], reinvestir: c.p[2] === 1 } : undefined;
    const operacoes = (c.o ?? "")
      .split("_")
      .filter(Boolean)
      .map((s, i) => {
        const [ticker, t, d, cotas, preco, taxas] = s.split(":");
        const data = d ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}` : "";
        return { id: `l${String(i).padStart(5, "0")}`, ticker, tipo: t === "c" ? "compra" : "venda", data, cotas: Number(cotas), preco: Number(preco), taxas: Number(taxas) };
      });
    return lerBackup(JSON.stringify({ carteira, operacoes, criterios: c.k, plano }));
  } catch {
    return { ok: false, erro: "O link está incompleto ou foi alterado. Gere um novo link no outro aparelho." };
  }
}

/** "hoje", "ontem", "há 5 dias", "nunca" */
export function tempoDesde(iso: string | null, agora = Date.now()): string {
  if (!iso) return "nunca";
  const dias = Math.floor((agora - new Date(iso).getTime()) / 86_400_000);
  if (dias <= 0) return "hoje";
  if (dias === 1) return "ontem";
  return `há ${dias} dias`;
}

/** Fundos do backup (posições digitadas + calculadas pelas operações), para mostrar antes de restaurar. */
export function fundosDoBackup(b: Backup): { ticker: string; cotas: number }[] {
  const comOps = new Set((b.operacoes ?? []).map((o) => o.ticker));
  return [
    ...b.carteira.filter((p) => !comOps.has(p.ticker)),
    ...consolidar(b.operacoes ?? []).posicoes,
  ]
    .map(({ ticker, cotas }) => ({ ticker, cotas }))
    .sort((a, b) => a.ticker.localeCompare(b.ticker));
}
