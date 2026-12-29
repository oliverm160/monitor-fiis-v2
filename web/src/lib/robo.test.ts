import { describe, expect, it, vi } from "vitest";
import { exportarConfig } from "./alertas";
import type { FundoMercado, Mercado } from "./mercado";
import { executarRobo } from "./robo";

const fundo = { ticker: "HGLG11", preco: 150, vp: 170, proventos: [], fonteProventos: null } as unknown as FundoMercado;
const mercado = { geradoEm: "2026-12-29T21:00:00Z", fundos: [fundo] } as Mercado;
const config = exportarConfig({ regras: [{ id: "x", ticker: "HGLG11", tipo: "pvpAbaixo", valor: 0.9 }], carteira: [] });
const base = { mercado, configTexto: config, token: "T", vistos: [] as string[], hoje: "2026-12-29", linkSite: "https://site" };

function telegram(updates: unknown[] = [{ message: { chat: { id: 42 } } }]) {
  return vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url);
    if (u.endsWith("/getUpdates")) return new Response(JSON.stringify({ ok: true, result: updates }));
    if (u.endsWith("/sendMessage")) return new Response(JSON.stringify({ ok: true, body: init?.body }));
    return new Response("", { status: 404 });
  });
}

describe("robô do Telegram", () => {
  it("manda o alerta novo para a conversa de quem falou com o robô", async () => {
    const buscar = telegram();
    const r = await executarRobo({ ...base, buscar });
    expect(r.enviados).toBe(1);
    expect(r.vistos).toEqual(["regra:r0"]);
    const corpo = JSON.parse(String(buscar.mock.calls[1][1]?.body));
    expect(corpo.chat_id).toBe("42");
    expect(corpo.text).toContain("HGLG11: P/VP abaixo de 0,90");
  });

  it("não repete o que já mandou", async () => {
    const buscar = telegram();
    const r = await executarRobo({ ...base, vistos: ["regra:r0"], buscar });
    expect(r.enviados).toBe(0);
    expect(buscar).not.toHaveBeenCalled();
  });

  it("sem configuração ou sem conversa, explica o que falta e não quebra", async () => {
    expect((await executarRobo({ ...base, token: undefined })).mensagem).toContain("TELEGRAM_TOKEN");
    expect((await executarRobo({ ...base, configTexto: "" })).mensagem).toContain("ALERTAS");
    const r = await executarRobo({ ...base, buscar: telegram([]) });
    expect(r.enviados).toBe(0);
    expect(r.vistos).toEqual([]); // tenta de novo na próxima vez
    expect(r.mensagem).toContain("Mande uma mensagem");
  });
});
