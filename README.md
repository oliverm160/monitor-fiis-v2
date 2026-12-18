# Monitor de FIIs

Site para acompanhar uma carteira de fundos imobiliários e encontrar oportunidades de compra.

- **Carteira:** patrimônio, resultado, renda mensal, yield on cost, número mágico, proventos por mês e diversificação por setor, com alertas de concentração.
- **Recomendações:** diz o que comprar, observar ou evitar (e, na sua carteira, aumentar, manter ou revisar), com o motivo de cada indicação. Usa 6 critérios: renda contra o seu DY mínimo, preço (P/VP), regularidade dos proventos, preservação do patrimônio por cota em 12 meses, porte e número de cotistas (dados da CVM) e concentração da sua carteira por fundo e por setor. Você ajusta o DY mínimo e os limites de concentração.
- **Radar:** triagem de FIIs por P/VP, DY, regularidade dos proventos e preço, com um score de 0 a 100 e alertas (P/VP muito baixo, proventos caindo, distribuição extraordinária).
- **Simulador de aporte:** divide um valor em cotas inteiras entre os melhores fundos, priorizando setores com pouco peso na carteira.
- **Base de fundos:** VP por cota de ~590 FIIs, lido automaticamente do informe mensal da CVM.

> Triagem matemática, não recomendação de investimento. Leia sempre o relatório gerencial do fundo.

## Como funciona

| Parte | Onde | O quê |
|---|---|---|
| Site | `web/` (Next.js 16, exportado como site estático) | Publicado no GitHub Pages pelo workflow `Publicar site` |
| Banco e login | Supabase (`supabase/migrations/`) | Carteira protegida por usuário (RLS); fundos, cotações e proventos só leitura |
| VP e proventos | workflow `Atualizar dados` (segunda, 06h) | Informe mensal da CVM (dados abertos). Provento estimado = DY do mês × VP |
| Cotações | workflow `Atualizar dados` (dias úteis, 18h30) | Fechamento pela API brapi.dev (Yahoo como reserva) |

Os dados de mercado ficam no banco: o site não consulta fontes externas a cada visita.

## Publicação (uma vez)

1. **Pages:** Settings > Pages > Build and deployment > Source: **GitHub Actions**.
2. **Secrets:** Settings > Secrets and variables > Actions > New repository secret:
   - `SUPABASE_SECRET_KEY`: Supabase > Project Settings > API Keys > Secret key.
   - `BRAPI_API_KEY`: chave grátis em brapi.dev/dashboard (opcional; sem ela o job tenta o Yahoo).
3. **Login:** Supabase > Authentication > URL Configuration > Site URL = endereço do site no Pages
   (ex.: `https://oliverm160.github.io/monitor-fiis-v2/`).
4. Faça merge na `main`. O site é publicado sozinho. Depois rode **Actions > Atualizar dados > Run workflow** (tudo).
5. Crie sua conta no site e, em seguida, desative novos cadastros: Supabase > Authentication > Sign In / Providers > desligue **Allow new users to sign up**.

## Desenvolvimento

```bash
cd web && npm install && npm run dev
```

```bash
cd web && npm test
```

Para rodar um job de dados localmente, preencha `web/.env.local` (veja `web/.env.example`) e:

```bash
cd web && npm run sincronizar -- cvm
```

## Versão anterior (Streamlit)

`app.py` e `analise.py` são o painel original em Python, mantido por enquanto. Para rodar: `streamlit run app.py`.
