// Robô do Telegram: roda no GitHub Actions depois de gerar os dados (scripts/alertas.mts).
// Confere as regras da variável ALERTAS e manda mensagem só dos alertas novos. Testado em robo.test.ts.
import { alertasCarteira, avaliarRegras, lerConfig, mensagemTelegram, novos, type DadosAlerta } from "./alertas";
import { montarRadar } from "./dados";
import type { FundoMercado, Mercado } from "./mercado";

export function montarDadosAlerta(fundos: FundoMercado[]): Map<string, DadosAlerta> {
  const radar = new Map(montarRadar(fundos).map((r) => [r.ticker, r]));
  return new Map(
    fundos.map((f) => [
      f.ticker,
      { ticker: f.ticker, preco: f.preco, pvp: radar.get(f.ticker)?.pvp ?? 0, dy12m: radar.get(f.ticker)?.dy12m ?? 0, proventos: f.proventos, oficial: f.fonteProventos === "oficial" },
    ]),
  );
}

type Entrada = {
  mercado: Mercado;
  configTexto?: string;
  token?: string;
  chatId?: string;
  vistos: string[]; // chaves dos alertas da última verificação
  hoje: string;
  linkSite: string;
  buscar?: typeof fetch;
};

export type Resultado = { vistos: string[]; enviados: number; mensagem: string };

/** Confere os alertas e manda os novos. Nunca lança erro: o resultado diz o que aconteceu. */
export async function executarRobo(e: Entrada): Promise<Resultado> {
  const buscar = e.buscar ?? fetch;
  const config = lerConfig(e.configTexto);
  if (!e.token) return { vistos: e.vistos, enviados: 0, mensagem: "Telegram não configurado (sem TELEGRAM_TOKEN): nada a fazer." };
  if (!config) return { vistos: e.vistos, enviados: 0, mensagem: "Variável ALERTAS vazia ou inválida: copie a configuração na página Alertas do site." };

  const dados = montarDadosAlerta(e.mercado.fundos);
  const atuais = [...avaliarRegras(config.regras, dados), ...alertasCarteira(config.carteira, dados, e.hoje)];
  const paraEnviar = novos(atuais, e.vistos);
  const chaves = atuais.map((a) => a.chave);
  if (!paraEnviar.length) return { vistos: chaves, enviados: 0, mensagem: `${atuais.length} alertas valendo, nenhum novo.` };

  const api = `https://api.telegram.org/bot${e.token}`;
  let chat = e.chatId;
  try {
    if (!chat) {
      // Sem TELEGRAM_CHAT_ID: usa a conversa de quem mandou a última mensagem para o robô
      const r = (await (await buscar(`${api}/getUpdates`)).json()) as { result?: { message?: { chat?: { id?: number } } }[] };
      const id = [...(r.result ?? [])].reverse().find((u) => u.message?.chat?.id)?.message?.chat?.id;
      if (!id) return { vistos: e.vistos, enviados: 0, mensagem: "Mande uma mensagem para o seu robô no Telegram (por exemplo \"oi\") para ele saber para quem enviar." };
      chat = String(id);
    }
    const res = await buscar(`${api}/sendMessage`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ chat_id: chat, text: mensagemTelegram(paraEnviar, e.linkSite), disable_web_page_preview: true }),
    });
    if (!res.ok) return { vistos: e.vistos, enviados: 0, mensagem: `O Telegram recusou a mensagem (HTTP ${res.status}). Confira o TELEGRAM_TOKEN.` };
  } catch (erro) {
    return { vistos: e.vistos, enviados: 0, mensagem: `Falha ao falar com o Telegram: ${erro instanceof Error ? erro.message : erro}` };
  }
  return { vistos: chaves, enviados: paraEnviar.length, mensagem: `${paraEnviar.length} alertas novos enviados.` };
}
