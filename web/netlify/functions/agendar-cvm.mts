import type { Config, Context } from "@netlify/functions";

// Segunda-feira 09:00 UTC = 06:00 em Brasília. A CVM publica informes ao longo do mês.
const agendarCVM = async (_req: Request, context: Context) => {
  const res = await fetch(`${context.site.url}/api/sincronizar-cvm`, {
    method: "POST",
    headers: { "x-sync-token": Netlify.env.get("SYNC_TOKEN") ?? "" },
  });
  console.log("Sincronização da CVM disparada:", res.status);
};
export default agendarCVM;

export const config: Config = { schedule: "0 9 * * 1" };
