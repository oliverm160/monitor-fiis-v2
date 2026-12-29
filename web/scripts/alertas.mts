// Manda no Telegram os alertas novos (regras da variável ALERTAS do GitHub).
// Roda no GitHub Actions depois de gerar os dados:  npm run alertas
// Guarda em .alertas/estado.json o que já foi avisado (o GitHub mantém esse arquivo entre as execuções).
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Mercado } from "../src/lib/mercado";
import { executarRobo } from "../src/lib/robo";

const raiz = join(dirname(fileURLToPath(import.meta.url)), "..");
const arquivoEstado = join(raiz, ".alertas", "estado.json");
const mercado = JSON.parse(readFileSync(join(raiz, "public", "dados", "mercado.json"), "utf8")) as Mercado;
const vistos: string[] = existsSync(arquivoEstado) ? (JSON.parse(readFileSync(arquivoEstado, "utf8")).vistos ?? []) : [];

const r = await executarRobo({
  mercado,
  configTexto: process.env.ALERTAS,
  token: process.env.TELEGRAM_TOKEN || undefined,
  chatId: process.env.TELEGRAM_CHAT_ID || undefined,
  vistos,
  hoje: new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" }),
  linkSite: process.env.SITE ?? "",
});
mkdirSync(dirname(arquivoEstado), { recursive: true });
writeFileSync(arquivoEstado, JSON.stringify({ vistos: r.vistos, em: new Date().toISOString() }));
console.log(r.mensagem);
