// Gera public/dados/mercado.json com cotações (brapi.dev, sem chave), proventos oficiais (Yahoo Finance)
// e dados da CVM.
// Roda no GitHub Actions antes de cada publicação do site:  npm run gerar-dados
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { baixarInformeCVM, juntarInformes } from "../src/lib/cvm";
import { baixarImoveisCVM, juntarImoveis, type Imoveis } from "../src/lib/imoveis";
import { baixarCdi, baixarIfix } from "../src/lib/indices";
import { interpretarListaBrapi, montarMercado, type Indices } from "../src/lib/mercado";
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

// IFIX e CDI para a comparação da carteira (antes dos proventos, para não pegar o limite de pedidos do Yahoo). Opcionais: sem eles o site só esconde a comparação.
let indices: Indices | undefined;
try {
  const desde = new Date(hoje);
  desde.setFullYear(desde.getFullYear() - 3);
  const [ifix, cdi] = await Promise.all([
    comTentativas("IFIX", () => baixarIfix()),
    comTentativas("CDI", () => baixarCdi(desde)),
  ]);
  indices = { ifix, cdi };
  console.log(`Índices: IFIX ${ifix.length} meses (até ${ifix.at(-1)?.[0]}), CDI ${cdi.length} meses (até ${cdi.at(-1)?.[0]})`);
} catch (e) {
  console.warn("Índices indisponíveis, a comparação com IFIX e CDI fica de fora:", e);
}

// Proventos oficiais (Yahoo Finance). Se falhar, o site usa a estimativa da CVM: não interrompe a publicação.
let oficiais = new Map<string, [string, number][]>();
let precos = new Map<string, [string, number][]>();
try {
  const r = await baixarDividendos(cotacoes.map((c) => c.ticker));
  oficiais = r.dados;
  precos = r.precos;
  console.log(`Proventos oficiais: ${r.dados.size} fundos, ${r.falhas} falhas`, r.falhas ? r.erros : "");
} catch (e) {
  console.warn("Proventos oficiais indisponíveis, usando a estimativa da CVM:", e);
}

// Vacância e inadimplência (informe trimestral da CVM). Opcional: sem ele a página do fundo só não mostra esses números.
let imoveis = new Map<string, Imoveis>();
for (const a of [ano - 1, ano]) {
  try {
    imoveis = juntarImoveis(imoveis, await comTentativas(`CVM trimestral ${a}`, () => baixarImoveisCVM(a)));
  } catch (e) {
    console.warn(`Informe trimestral de ${a} indisponível:`, e instanceof Error ? e.message : e);
  }
}
console.log(`Imóveis (vacância): ${imoveis.size} fundos`);

const mercado = montarMercado(informe, cotacoes, hoje, oficiais, precos, indices, imoveis);
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, JSON.stringify(mercado));
const comVP = mercado.fundos.filter((f) => f.vp).length;
const comOficial = mercado.fundos.filter((f) => f.fonteProventos === "oficial").length;
console.log(`${mercado.fundos.length} fundos com cotação, ${comVP} com dados da CVM, ${comOficial} com proventos oficiais -> ${destino}`);
