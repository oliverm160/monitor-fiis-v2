// Jobs de dados, rodados pelo GitHub Actions (.github/workflows/dados.yml).
//   npx tsx scripts/sincronizar.mts cvm        -> VP e proventos de todos os FIIs (informe mensal da CVM)
//   npx tsx scripts/sincronizar.mts cotacoes   -> cotação de fechamento dos fundos do radar e das carteiras
// Variáveis: SUPABASE_URL, SUPABASE_SECRET_KEY e, para cotações, BRAPI_API_KEY (opcional, Yahoo é reserva).
import { clienteServidor, sincronizarCotacoes, sincronizarCVM, tickersAcompanhados } from "../src/lib/sincronizar";

const url = process.env.SUPABASE_URL;
const chave = process.env.SUPABASE_SECRET_KEY;
if (!url || !chave) {
  console.error("Defina SUPABASE_URL e SUPABASE_SECRET_KEY (secrets do repositório no GitHub).");
  process.exit(1);
}
const db = clienteServidor(url, chave);
const tarefa = process.argv[2];

if (tarefa === "cvm") {
  const r = await sincronizarCVM(db);
  console.log(`CVM: ${r.fundos} fundos e ${r.proventos} proventos mensais gravados`);
} else if (tarefa === "cotacoes") {
  const tickers = await tickersAcompanhados(db);
  const r = await sincronizarCotacoes(db, tickers, process.env.BRAPI_API_KEY || undefined);
  console.log(`Cotações: ${r.gravadas} de ${tickers.length} gravadas`);
  if (r.falhas.length) console.warn(`Falhas: ${r.falhas.join(", ")}`);
  if (r.gravadas === 0) process.exit(1); // nenhuma cotação: falha visível no GitHub
} else {
  console.error('Use "cvm" ou "cotacoes".');
  process.exit(1);
}
