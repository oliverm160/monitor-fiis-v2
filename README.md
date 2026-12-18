# Monitor de FIIs

Site para acompanhar uma carteira de fundos imobiliários e encontrar oportunidades de compra.

- **Carteira:** patrimônio, resultado, renda mensal, yield on cost, número mágico, proventos por mês e diversificação por setor, com alertas de concentração. Fica salva **só no seu navegador**: não há conta nem login. Use "Exportar CSV" como backup ou para levar a outro aparelho.
- **Recomendações:** diz o que comprar, observar ou evitar (e, na sua carteira, aumentar, manter ou revisar), com o motivo de cada indicação. Analisa todos os FIIs da bolsa com informe na CVM usando 6 critérios: renda contra o seu DY mínimo, preço (P/VP), regularidade dos proventos, preservação do patrimônio por cota em 12 meses, porte e número de cotistas, e concentração da sua carteira por fundo e por setor. Você ajusta o DY mínimo e os limites de concentração.
- **Radar:** triagem de todos os FIIs por P/VP, DY, regularidade, patrimônio e preço, com um score de 0 a 100 e alertas.
- **Simulador de aporte:** divide um valor em cotas inteiras entre os melhores fundos, priorizando setores com pouco peso na carteira.
- **Base de fundos:** os ~375 FIIs e Fiagros negociados na bolsa, com cotação, VP, P/VP, patrimônio e cotistas.

> Triagem matemática, não recomendação de investimento. Leia sempre o relatório gerencial do fundo.

## Como funciona

Não há banco de dados, servidor nem chaves de API.

| Parte | Onde | O quê |
|---|---|---|
| Site | `web/` (Next.js 16, exportado como site estático) | Publicado no GitHub Pages pelo workflow `Publicar site` |
| Dados de mercado | `web/public/dados/mercado.json`, gerado por `npm run gerar-dados` | Cotações do último pregão (lista pública da brapi.dev) + informe mensal da CVM (VP, proventos estimados = DY do mês × VP, patrimônio, cotistas) |
| Atualização | workflow `Publicar site` | Dias úteis às 18h30 (Brasília), a cada push na `main` ou manual. Se uma fonte falhar, o site anterior continua no ar |
| Sua carteira e critérios | `localStorage` do navegador | Nada sai do seu aparelho |

Setores com * são estimados pela composição da carteira do fundo (CRI, imóveis ou cotas de outros FIIs); os fundos mais conhecidos têm o setor conferido em `web/src/lib/setores.ts`.

## Publicação (uma vez)

1. **Pages:** Settings > Pages > Build and deployment > Source: **GitHub Actions**.
2. Faça merge na `main`. O site é publicado sozinho em `https://oliverm160.github.io/monitor-fiis-v2/`.

O GitHub desliga workflows agendados de repositórios sem nenhuma atividade por 60 dias. Se a data "Dados de…" no topo do site parar de mudar, reative em Actions > Publicar site.

## Desenvolvimento

```bash
cd web && npm install && npm run gerar-dados && npm run dev
```

```bash
cd web && npm test
```

## Versão anterior (Streamlit)

`app.py` e `analise.py` são o painel original em Python, mantido por enquanto. Para rodar: `streamlit run app.py`.
