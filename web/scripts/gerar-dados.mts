// Gera public/dados/mercado.json com cotações (brapi.dev, sem chave), proventos oficiais (Yahoo Finance)
// e dados da CVM.
// Roda no GitHub Actions antes de cada publicação do site:  npm run gerar-dados
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baixarInformeCVM, juntarInformes } from "../src/lib/cvm";
import { interpretarListaBrapi, montarMercado } from "../src/lib/mercado";
import { baixarDividendos } from "../src/lib/yahoo";

const destino = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "dados", "mercado.json");

async function comTentativas<T>(nome: string, fn: () => Promise<T>, vezes = 3): Promise<T> {
  for (let i = 1; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (i >= vezes) throw e;
      console.warn(`${nome}: tentativa ${i} falhou (${e instanceof Error ? e.message : e}), tentando de novo…`);
      await new Promise((r) => setTimeout(r, 5000 * i));
    }
  }
}

const hoje = new Date();
const ano = hoje.getFullYear();
// Ano anterior sempre: são precisos 12 meses de proventos e o VP de 12 meses atrás
let informe = await comTentativas(`CVM ${ano - 1}`, () => baixarInformeCVM(ano - 1));
try {
  informe = juntarInformes(informe, await comTentativas(`CVM ${ano}`, () => baixarInformeCVM(ano)));
} catch (e) {
  console.warn(`Informe de ${ano} indisponível (normal no começo do ano):`, e);
}

const cotacoes = await comTentativas("brapi", async () => {
  const res = await fetch("https://brapi.dev/api/quote/list?type=fund&limit=2000");
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const lista = interpretarListaBrapi(await res.json());
  if (lista.length < 200) throw new Error(`só ${lista.length} FIIs com cotação`);
  return lista;
});

// Proventos oficiais (Yahoo Finance). Se falhar, o site usa a estimativa da CVM: não interrompe a publicação.
let oficiais = new Map<string, [string, number][]>();
try {
  const r = await baixarDividendos(cotacoes.map((c) => c.ticker));
  oficiais = r.dados;
  console.log(`Proventos oficiais: ${r.dados.size} fundos, ${r.falhas} falhas`, r.falhas ? r.erros : "");
} catch (e) {
  console.warn("Proventos oficiais indisponíveis, usando a estimativa da CVM:", e);
}

const mercado = montarMercado(informe, cotacoes, hoje, oficiais);
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, JSON.stringify(mercado));
const comVP = mercado.fundos.filter((f) => f.vp).length;
const comOficial = mercado.fundos.filter((f) => f.fonteProventos === "oficial").length;
console.log(`${mercado.fundos.length} fundos com cotação, ${comVP} com dados da CVM, ${comOficial} com proventos oficiais -> ${destino}`);
