import type { Config, Context } from "@netlify/functions";

// Dias úteis às 21:30 UTC = 18:30 em Brasília, depois do fechamento da B3.
// ~36 fundos x 22 dias ≈ 800 requisições/mês: cabe no plano gratuito da brapi (1.000).
const agendarCotacoes = async (_req: Request, context: Context) => {
  const res = await fetch(`${context.site.url}/api/sincronizar-cotacoes`, {
    method: "POST",
    headers: { "x-sync-token": Netlify.env.get("SYNC_TOKEN") ?? "" },
  });
  console.log("Atualização de cotações disparada:", res.status);
};
export default agendarCotacoes;

export const config: Config = { schedule: "30 21 * * 1-5" };
