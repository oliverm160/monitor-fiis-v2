import type { Config } from "@netlify/functions";
import { sincronizarCotacoes, tickersAcompanhados } from "../../src/lib/sincronizar";
import { bancoServidor, tokenValido } from "../lib/comum";

// Segundo plano: cotação de todos os fundos do radar e das carteiras.
const sincronizarPrecos = async (req: Request) => {
  if (!tokenValido(req)) return console.warn("Chamada sem token válido ignorada");
  const db = bancoServidor();
  const r = await sincronizarCotacoes(db, await tickersAcompanhados(db), Netlify.env.get("BRAPI_API_KEY"));
  console.log(`Cotações: ${r.gravadas} gravadas. Falhas: ${r.falhas.join(", ") || "nenhuma"}`);
};
export default sincronizarPrecos;

export const config: Config = { background: true, path: "/api/sincronizar-cotacoes", method: "POST" };
