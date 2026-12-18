# Monitor de FIIs

Site para acompanhar uma carteira de fundos imobiliários e encontrar oportunidades de compra.

- **Carteira:** patrimônio, resultado, renda mensal, yield on cost, número mágico, proventos por mês e diversificação por setor, com alertas de concentração.
- **Radar:** triagem de FIIs por P/VP, DY, regularidade dos proventos e preço, com um score de 0 a 100 e alertas (P/VP muito baixo, proventos caindo, distribuição extraordinária).
- **Simulador de aporte:** divide um valor em cotas inteiras entre os melhores fundos, priorizando setores com pouco peso na carteira.
- **Base de fundos:** VP por cota de ~590 FIIs, lido automaticamente do informe mensal da CVM.

> Triagem matemática, não recomendação de investimento. Leia sempre o relatório gerencial do fundo.

## Como funciona

| Parte | Onde | O quê |
|---|---|---|
| Site | `web/` (Next.js 16) | Páginas no navegador; login e dados pelo Supabase |
| Banco e login | Supabase (`supabase/migrations/`) | Carteira protegida por usuário (RLS); fundos, cotações e proventos só leitura |
| VP e proventos | `web/netlify/functions/sincronizar-cvm.mts` | Toda segunda, baixa o informe mensal da CVM (dados abertos). Provento estimado = DY do mês × VP |
| Cotações | `web/netlify/functions/sincronizar-cotacoes.mts` | Dias úteis às 18h30, preço de fechamento pela API brapi.dev (Yahoo como reserva) |

Os dados de mercado ficam no banco: o site não consulta fontes externas a cada visita.

## Configuração na Netlify

Base directory: `web`. Variáveis de ambiente (escopo **Builds** e **Functions**):

| Variável | Valor |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | URL do projeto Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Chave publicável (`sb_publishable_...`) |
| `SUPABASE_SECRET_KEY` | **Secreta.** Supabase > Project Settings > API Keys > Secret key |
| `SYNC_TOKEN` | **Secreta.** Senha longa qualquer, protege as rotas de sincronização |
| `BRAPI_API_KEY` | **Secreta.** Chave grátis em brapi.dev/dashboard (1.000 consultas/mês bastam) |

Para rodar a sincronização na hora (por exemplo, logo após publicar):

```bash
curl -X POST -H "x-sync-token: SEU_TOKEN" https://SEU-SITE.netlify.app/api/sincronizar-cvm
```

```bash
curl -X POST -H "x-sync-token: SEU_TOKEN" https://SEU-SITE.netlify.app/api/sincronizar-cotacoes
```

## Desenvolvimento

```bash
cd web && npm install && npm run dev
```

```bash
cd web && npm test
```

## Versão anterior (Streamlit)

`app.py` e `analise.py` são o painel original em Python, mantido por enquanto. Para rodar: `streamlit run app.py`.
