import { clienteServidor } from "../../src/lib/sincronizar";

/** Cliente do Supabase com a chave secreta (só no servidor). */
export function bancoServidor() {
  const url = Netlify.env.get("NEXT_PUBLIC_SUPABASE_URL");
  const chave = Netlify.env.get("SUPABASE_SECRET_KEY");
  if (!url || !chave) throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL e SUPABASE_SECRET_KEY na Netlify");
  return clienteServidor(url, chave);
}

export function tokenValido(req: Request): boolean {
  const token = Netlify.env.get("SYNC_TOKEN");
  return !!token && req.headers.get("x-sync-token") === token;
}
