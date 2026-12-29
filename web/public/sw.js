// Service worker do Monitor de FIIs: deixa o site abrir sem internet com os últimos dados vistos.
// - Páginas e dados de mercado: tenta a internet primeiro; sem conexão, usa a cópia guardada.
// - Arquivos do site com hash no nome (/_next/static/): guardados de vez, porque nunca mudam.
// Mude VERSAO para descartar as cópias antigas.
const VERSAO = "v5";
const CACHE = `monitor-fiis-${VERSAO}`;
const BASE = new URL(self.registration.scope).pathname; // "/" ou "/monitor-fiis-v2/"
// Todas as páginas são guardadas já na instalação (são poucas e pequenas), junto com os dados
const PAGINAS = ["", "renda/", "recomendacoes/", "radar/", "aporte/", "alertas/", "calculadora/", "acoes/", "etfs/", "ativo/", "ir/", "fundos/", "comparar/", "fundo/"];
const INICIAIS = [...PAGINAS.map((p) => BASE + p), `${BASE}dados/mercado.json`];

// Página mostrada quando não há internet nem cópia guardada (nunca mostra outra página no lugar)
const SEM_INTERNET = `<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Sem internet</title><body style="font-family:system-ui,sans-serif;display:grid;place-items:center;min-height:90vh;margin:0;padding:24px;text-align:center;color:#191919;background:#f6f7f9">
<div><p style="font-size:44px;margin:0">📶</p><h1 style="font-size:20px">Sem internet</h1>
<p style="color:#5c6370">Esta página ainda não foi guardada neste aparelho. Conecte-se e tente de novo.</p>
<p><a href="${BASE}" style="color:#257de0">Abrir a carteira</a></p></div></body></html>`;

/** Guarda as páginas, os dados e o código (JS/CSS) que cada página usa, para todas abrirem sem internet. */
async function guardarTudo() {
  const cache = await caches.open(CACHE);
  await cache.addAll(INICIAIS);
  const arquivos = new Set();
  for (const p of PAGINAS) {
    const html = await (await cache.match(BASE + p))?.text();
    for (const m of html?.matchAll(/["'(]([^"'()\s]*\/_next\/static\/[^"'()\s]+)/g) ?? []) arquivos.add(new URL(m[1], self.location.origin).href);
  }
  await Promise.all([...arquivos].map((u) => cache.add(u).catch(() => undefined)));
}

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    guardarTudo()
      .catch(() => undefined) // sem internet na instalação: guarda conforme as páginas forem abertas
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n.startsWith("monitor-fiis-") && n !== CACHE).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

async function primeiroRede(pedido) {
  const cache = await caches.open(CACHE);
  try {
    const resposta = await fetch(pedido);
    if (resposta.ok) cache.put(pedido, resposta.clone());
    return resposta;
  } catch {
    const guardada = await cache.match(pedido, { ignoreSearch: true });
    if (guardada) return guardada;
    if (pedido.mode === "navigate") return new Response(SEM_INTERNET, { status: 503, headers: { "Content-Type": "text/html; charset=utf-8" } });
    throw new Error("sem internet e sem cópia guardada"); // o site trata (ex.: carrega a página inteira)
  }
}

async function primeiroCache(pedido) {
  const guardada = await caches.match(pedido);
  if (guardada) return guardada;
  const resposta = await fetch(pedido);
  if (resposta.ok) (await caches.open(CACHE)).put(pedido, resposta.clone());
  return resposta;
}

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin || !url.pathname.startsWith(BASE)) return; // links externos: o navegador cuida
  if (url.pathname.startsWith(`${BASE}_next/static/`)) evento.respondWith(primeiroCache(pedido));
  else evento.respondWith(primeiroRede(pedido));
});
