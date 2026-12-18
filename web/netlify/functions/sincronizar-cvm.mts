import type { Config } from "@netlify/functions";
import { sincronizarCVM } from "../../src/lib/sincronizar";
import { bancoServidor, tokenValido } from "../lib/comum";

// Segundo plano (até 15 min): VP e proventos de todos os FIIs pelo informe mensal da CVM.
const sincronizarInformes = async (req: Request) => {
  if (!tokenValido(req)) return console.warn("Chamada sem token válido ignorada");
  const r = await sincronizarCVM(bancoServidor());
  console.log(`CVM: ${r.fundos} fundos e ${r.proventos} proventos mensais gravados`);
};
export default sincronizarInformes;

export const config: Config = { background: true, path: "/api/sincronizar-cvm", method: "POST" };
