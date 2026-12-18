import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { baixarInformeCVM, vpHa12Meses, type InformeCVM } from "./cvm";
import { buscarPreco, type Preco } from "./cotacoes";

export function clienteServidor(url: string, chaveSecreta: string): SupabaseClient {
  return createClient(url, chaveSecreta, { auth: { persistSession: false, autoRefreshToken: false } });
}

async function emLotes<T, R>(itens: T[], limite: number, fn: (x: T) => Promise<R>): Promise<R[]> {
  const out: R[] = new Array(itens.length);
  let i = 0;
  await Promise.all(
    Array.from({ length: Math.min(limite, itens.length) }, async () => {
      while (i < itens.length) {
        const k = i++;
        out[k] = await fn(itens[k]);
      }
    }),
  );
  return out;
}

async function gravarEmLotes(db: SupabaseClient, tabela: string, linhas: object[], conflito: string) {
  for (let i = 0; i < linhas.length; i += 500) {
    const { error } = await db.from(tabela).upsert(linhas.slice(i, i + 500), { onConflict: conflito });
    if (error) throw new Error(`${tabela}: ${error.message}`);
  }
}

/** Junta dois anos de informes, ficando com o VP mais novo de cada fundo e o histórico de VP dos dois anos. */
export function juntarInformes(a: InformeCVM, b: InformeCVM): InformeCVM {
  const vps = new Map(a.vps.map((v) => [v.ticker, v]));
  for (const v of b.vps) {
    const atual = vps.get(v.ticker);
    const historico = new Map([...(atual?.historicoVP ?? []), ...v.historicoVP].map((h) => [h.mes, h]));
    const historicoVP = [...historico.values()].sort((x, y) => x.mes.localeCompare(y.mes));
    if (!atual || v.dataRef > atual.dataRef) vps.set(v.ticker, { ...v, historicoVP });
    else vps.set(v.ticker, { ...atual, historicoVP });
  }
  const prov = new Map(a.proventos.map((p) => [`${p.ticker}|${p.mes}`, p]));
  for (const p of b.proventos) prov.set(`${p.ticker}|${p.mes}`, p);
  return { vps: [...vps.values()], proventos: [...prov.values()] };
}

/** Semanal: VP e proventos mensais de todos os FIIs, pelo informe mensal da CVM. */
export async function sincronizarCVM(db: SupabaseClient, hoje = new Date()) {
  const ano = hoje.getFullYear();
  // Ano anterior sempre: precisamos de 12 meses de proventos
  const anterior = await baixarInformeCVM(ano - 1);
  let informe = anterior;
  try {
    informe = juntarInformes(anterior, await baixarInformeCVM(ano));
  } catch (e) {
    console.warn(`Informe de ${ano} indisponível (normal no começo do ano):`, e);
  }

  const { data: existentes, error } = await db.from("funds").select("ticker");
  if (error) throw new Error(error.message);
  const conhecidos = new Set((existentes ?? []).map((f) => f.ticker as string));
  const agora = new Date().toISOString();
  const linha = (v: InformeCVM["vps"][number]) => ({
    ticker: v.ticker,
    name: v.nome,
    cnpj: v.cnpj,
    vp_per_share: Math.round(v.vpPorCota * 1e4) / 1e4,
    vp_ref_date: v.dataRef,
    net_worth: v.patrimonio > 0 ? Math.round(v.patrimonio) : null,
    shareholders: v.cotistas,
    vp_12m_ago: (() => {
      const antigo = vpHa12Meses(v);
      return antigo === null ? null : Math.round(antigo * 1e4) / 1e4;
    })(),
    updated_at: agora,
  });
  const validos = informe.vps.filter((v) => /^[A-Z]{4}1[1-3]$/.test(v.ticker));
  // Fundos já cadastrados mantêm setor e radar; os novos entram fora do radar
  await gravarEmLotes(db, "funds", validos.filter((v) => conhecidos.has(v.ticker)).map(linha), "ticker");
  await gravarEmLotes(db, "funds", validos.filter((v) => !conhecidos.has(v.ticker)).map((v) => ({ ...linha(v), in_radar: false })), "ticker");

  const corte = new Date(hoje);
  corte.setMonth(corte.getMonth() - 15);
  const tickersValidos = new Set(validos.map((v) => v.ticker));
  const proventos = informe.proventos
    .filter((p) => tickersValidos.has(p.ticker) && p.mes >= corte.toISOString().slice(0, 10))
    .map((p) => ({ ticker: p.ticker, ref_month: p.mes, per_share: Math.round(p.porCota * 1e6) / 1e6 }));
  await gravarEmLotes(db, "fund_dividends", proventos, "ticker,ref_month");
  return { fundos: validos.length, proventos: proventos.length };
}

/** Tickers que precisam de cotação: os do radar e os de qualquer carteira. */
export async function tickersAcompanhados(db: SupabaseClient): Promise<string[]> {
  const [{ data: radar }, { data: carteiras }] = await Promise.all([
    db.from("funds").select("ticker").eq("in_radar", true),
    db.from("holdings").select("ticker"),
  ]);
  return [...new Set([...(radar ?? []), ...(carteiras ?? [])].map((r) => r.ticker as string))].sort();
}

/** Busca e grava cotações. Devolve as que falharam. */
export async function sincronizarCotacoes(db: SupabaseClient, tickers: string[], chaveBrapi?: string) {
  const precos: Preco[] = await emLotes(tickers, 3, (t) => buscarPreco(t, chaveBrapi));
  const ok = precos.filter((p) => p.preco !== null);
  const agora = new Date().toISOString();
  await gravarEmLotes(
    db,
    "quotes",
    ok.map((p) => ({ ticker: p.ticker, price: p.preco, source: p.fonte, updated_at: agora })),
    "ticker",
  );
  return { gravadas: ok.length, falhas: precos.filter((p) => p.preco === null).map((p) => `${p.ticker} (${p.erro})`) };
}
