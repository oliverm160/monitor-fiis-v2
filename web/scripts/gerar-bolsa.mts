// Gera public/dados/bolsa.json: as ações e os ETFs mais negociados, com preços e dividendos de 5 anos
// (Yahoo Finance) e o balanço das empresas (CVM). Roda no GitHub Actions depois de gerar-dados:  npm run gerar-bolsa
// Opcional: se falhar, o site continua com os fundos imobiliários e só esconde as páginas de ações e ETFs.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { escolherAtivos, montarBolsa, type ItemLista } from "../src/lib/bolsa";
import { baixarBalancos, baixarPapeis, fundamentos, papelDe, type Balanco, type Papel } from "../src/lib/empresas";
import { baixarDividendos } from "../src/lib/yahoo";

const destino = join(dirname(fileURLToPath(import.meta.url)), "..", "public", "dados", "bolsa.json");
const ano = new Date().getFullYear();

async function lista(tipo: string): Promise<ItemLista[]> {
  for (let i = 1; ; i++) {
    const res = await fetch(`https://brapi.dev/api/quote/list?type=${tipo}&limit=2000`);
    if (res.ok) return ((await res.json()) as { stocks?: ItemLista[] }).stocks ?? [];
    if (i >= 3) throw new Error(`brapi (${tipo}): HTTP ${res.status}`);
    await new Promise((r) => setTimeout(r, 5000 * i));
  }
}

const escolhidos = escolherAtivos(await lista("stock"), await lista("fund"));
console.log(`Escolhidos: ${escolhidos.acoes.length} ações e ${escolhidos.etfs.length} ETFs`);

// Balanços (CVM): códigos de negociação no FCA; lucro, patrimônio e dívida nos ITR e DFP de 2 anos
let papeis = new Map<string, Papel>();
for (const a of [ano, ano - 1]) {
  try {
    papeis = await baixarPapeis(a);
    break;
  } catch (e) {
    console.warn(`FCA ${a} indisponível:`, e instanceof Error ? e.message : e);
  }
}
const cnpjs = new Set(escolhidos.acoes.flatMap((a) => papelDe(papeis, a.ticker)?.cnpj ?? []));
const porCnpj = new Map<string, Balanco[]>();
for (const [tipo, a] of [["itr", ano], ["itr", ano - 1], ["dfp", ano - 1], ["dfp", ano - 2]] as const) {
  try {
    for (const [c, b] of await baixarBalancos(tipo, a, cnpjs)) porCnpj.set(c, [...(porCnpj.get(c) ?? []), b]);
  } catch (e) {
    console.warn(`${tipo.toUpperCase()} ${a} indisponível:`, e instanceof Error ? e.message : e);
  }
}
const balancos = new Map([...porCnpj].flatMap(([c, bs]) => {
  const f = fundamentos(bs);
  return f ? [[c, f] as const] : [];
}));
console.log(`Balanços: ${balancos.size} de ${cnpjs.size} empresas`);

// Preços e dividendos (Yahoo), 5 anos
const r = await baixarDividendos([...escolhidos.acoes, ...escolhidos.etfs].map((a) => a.ticker), { periodo: "5y" });
console.log(`Yahoo: ${r.precos.size} com preços, ${r.dados.size} com dividendos, ${r.falhas} falhas`, r.falhas ? r.erros : "");
if (r.precos.size < 20) throw new Error("Yahoo não respondeu: bolsa.json não foi gerado");

const bolsa = montarBolsa(escolhidos, { dividendos: r.dados, precos: r.precos }, papeis, balancos, new Date());
mkdirSync(dirname(destino), { recursive: true });
writeFileSync(destino, JSON.stringify(bolsa));
console.log(`${bolsa.acoes.length} ações e ${bolsa.etfs.length} ETFs -> ${destino}`);
