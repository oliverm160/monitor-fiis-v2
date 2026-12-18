import type { Config } from "@netlify/functions";
import { sincronizarCotacoes } from "../../src/lib/sincronizar";
import { bancoServidor } from "../lib/comum";

// Chamada pelo site logo depois de adicionar um FII novo na carteira, para não esperar o job diário.
// Exige o token de login do usuário e só busca fundos que ainda não têm cotação recente.
const atualizarCotacao = async (req: Request) => {
  const jwt = req.headers.get("authorization")?.replace(/^Bearer /, "");
  const db = bancoServidor();
  const { data: usuario } = jwt ? await db.auth.getUser(jwt) : { data: { user: null } };
  if (!usuario?.user) return Response.json({ erro: "não autenticado" }, { status: 401 });

  const corpo = (await req.json().catch(() => ({}))) as { tickers?: unknown };
  const pedidos = (Array.isArray(corpo.tickers) ? corpo.tickers : [])
    .map((t) => String(t).toUpperCase())
    .filter((t) => /^[A-Z]{4}1[1-3]$/.test(t))
    .slice(0, 5);
  const umDiaAtras = new Date(Date.now() - 86_400_000).toISOString();
  const { data: recentes } = await db.from("quotes").select("ticker").in("ticker", pedidos).gte("updated_at", umDiaAtras);
  const faltando = pedidos.filter((t) => !(recentes ?? []).some((r) => r.ticker === t));
  if (faltando.length === 0) return Response.json({ gravadas: 0, falhas: [] });
  return Response.json(await sincronizarCotacoes(db, faltando, Netlify.env.get("BRAPI_API_KEY")));
};
export default atualizarCotacao;

export const config: Config = { path: "/api/atualizar-cotacao", method: "POST" };
