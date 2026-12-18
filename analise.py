"""Funções de análise de FIIs, sem dependência do Streamlit (fáceis de testar)."""
from __future__ import annotations

import math

import pandas as pd

MESES_JANELA = 12


def _sem_fuso(serie: pd.Series) -> pd.Series:
    """Remove o fuso horário do índice, aceitando índices com ou sem fuso."""
    serie = serie.copy()
    idx = pd.DatetimeIndex(serie.index)
    if idx.tz is not None:
        idx = idx.tz_localize(None)
    serie.index = idx
    return serie.sort_index()


def metricas_dividendos(divs: pd.Series | None, preco: float, hoje: pd.Timestamp | None = None) -> dict:
    """Calcula métricas de proventos dos últimos 12 meses.

    - dy_12m: soma dos proventos de 12m / preço atual
    - media_mensal: soma de 12m / 12 (estimativa mais estável que o último provento)
    - meses_pagos: em quantos dos últimos 12 meses houve pagamento (consistência)
    - tendencia_pct: média dos últimos 6 meses vs. 6 meses anteriores
    - cv: coeficiente de variação dos pagamentos (volatilidade do provento)
    """
    vazio = {
        "ultimo_div": 0.0, "total_12m": 0.0, "media_mensal": 0.0, "dy_12m": 0.0,
        "meses_pagos": 0, "tendencia_pct": 0.0, "cv": 0.0, "serie_12m": pd.Series(dtype=float),
    }
    if divs is None or len(divs) == 0:
        return vazio

    hoje = hoje or pd.Timestamp.now()
    divs = _sem_fuso(divs)
    limite = hoje - pd.DateOffset(months=MESES_JANELA)
    d12 = divs[divs.index >= limite]
    if d12.empty:
        return vazio

    total = float(d12.sum())
    meses_pagos = d12.index.to_period("M").nunique()
    meio = hoje - pd.DateOffset(months=6)
    recentes = d12[d12.index >= meio]
    antigos = d12[d12.index < meio]
    tendencia = 0.0
    if not antigos.empty and not recentes.empty and antigos.mean() > 0:
        tendencia = (recentes.mean() / antigos.mean() - 1) * 100
    cv = round(float(d12.std(ddof=0) / d12.mean()), 6) if len(d12) > 1 and d12.mean() > 0 else 0.0

    return {
        "ultimo_div": float(d12.iloc[-1]),
        "total_12m": total,
        "media_mensal": total / MESES_JANELA,
        "dy_12m": (total / preco * 100) if preco > 0 else 0.0,
        "meses_pagos": int(meses_pagos),
        "tendencia_pct": float(tendencia),
        "cv": cv,
        "serie_12m": d12,
    }


def calcular_score(dy_12m: float, p_vp: float, meses_pagos: int, tendencia_pct: float, cv: float) -> float:
    """Score de oportunidade (0 a ~100).

    O score antigo (DY + desconto*0.5) premiava fundos com P/VP muito baixo
    (muitas vezes "armadilhas de valor") e ignorava a regularidade dos proventos.
    Este considera:
      * DY 12m (peso 40) — normalizado até 14% a.a.
      * Desconto sobre o VP (peso 25) — o ganho para de crescer abaixo de P/VP 0,80
        e é penalizado abaixo de 0,70 (sinal de risco, não de barganha).
      * Consistência (peso 20) — meses com pagamento nos últimos 12.
      * Estabilidade (peso 15) — proventos pouco voláteis e sem queda recente.
    """
    nota_dy = min(max(dy_12m, 0) / 14.0, 1.0) * 40

    if p_vp <= 0:
        nota_desc = 0.0
    elif p_vp < 0.70:
        nota_desc = 10.0  # desconto exagerado: o mercado pode estar precificando problema
    else:
        desconto = min(max(1 - p_vp, 0), 0.20)  # satura em 20% de desconto
        nota_desc = desconto / 0.20 * 25
        if p_vp > 1.05:
            nota_desc -= min((p_vp - 1.05) * 100, 10)  # ágio caro tira pontos

    nota_consist = min(meses_pagos, 12) / 12 * 20

    nota_estab = 15.0
    nota_estab -= min(cv, 1.0) * 7.5
    if tendencia_pct < 0:
        nota_estab -= min(abs(tendencia_pct) / 20, 1.0) * 7.5
    nota_estab = max(nota_estab, 0.0)

    return round(min(max(nota_dy + nota_desc + nota_consist + nota_estab, 0.0), 100.0), 1)


def alertas_fundo(p_vp: float, meses_pagos: int, tendencia_pct: float, dy_12m: float) -> list[str]:
    alertas = []
    if 0 < p_vp < 0.70:
        alertas.append("P/VP muito baixo: investigue vacância/inadimplência")
    if p_vp > 1.10:
        alertas.append("Negociado com ágio alto")
    if meses_pagos < 10:
        alertas.append(f"Pagou só {meses_pagos}/12 meses")
    if tendencia_pct <= -10:
        alertas.append(f"Proventos caindo ({tendencia_pct:.0f}%)")
    if dy_12m > 16:
        alertas.append("DY anormalmente alto: pode ser não recorrente")
    return alertas


def numero_magico(preco: float, media_mensal: float) -> int:
    """Cotas necessárias para que o provento mensal compre 1 nova cota sozinho."""
    if media_mensal <= 0 or preco <= 0:
        return 0
    return math.ceil(preco / media_mensal)


def alocacao_por_setor(df_carteira: pd.DataFrame) -> pd.DataFrame:
    df = df_carteira.groupby("Setor", as_index=False)["Saldo Atual (R$)"].sum()
    total = df["Saldo Atual (R$)"].sum()
    df["Peso (%)"] = (df["Saldo Atual (R$)"] / total * 100).round(1) if total > 0 else 0.0
    return df.sort_values("Peso (%)", ascending=False)


def sugerir_aporte(
    valor: float,
    candidatos: pd.DataFrame,
    pesos_setor_atuais: dict[str, float],
    max_por_fundo_pct: float = 40.0,
) -> pd.DataFrame:
    """Distribui um aporte entre os candidatos.

    Estratégia: prioriza Score alto e setores sub-representados na carteira
    (diversificação), compra apenas cotas inteiras e limita a fatia de cada fundo.
    `candidatos` precisa das colunas FII, Setor, Preço Atual (R$), Score, Média Mensal (R$).
    """
    colunas = ["FII", "Setor", "Cotas a Comprar", "Preço Atual (R$)", "Valor (R$)", "Renda Mensal Extra (R$)"]
    if valor <= 0 or candidatos.empty:
        return pd.DataFrame(columns=colunas)

    df = candidatos.copy()
    # Bônus para setores com pouco peso na carteira (0% de peso => +30%)
    df["prioridade"] = df.apply(
        lambda r: r["Score"] * (1 + 0.3 * (1 - min(pesos_setor_atuais.get(r["Setor"], 0) / 100 * 3, 1))),
        axis=1,
    )
    df = df.sort_values("prioridade", ascending=False).reset_index(drop=True)

    teto_fundo = valor * max_por_fundo_pct / 100
    cotas = {t: 0 for t in df["FII"]}
    gasto = {t: 0.0 for t in df["FII"]}
    restante = valor

    # Rodadas: a cada volta cada fundo (na ordem de prioridade) recebe 1 cota se couber
    comprou = True
    while comprou:
        comprou = False
        for _, r in df.iterrows():
            p = r["Preço Atual (R$)"]
            if p <= restante and gasto[r["FII"]] + p <= max(teto_fundo, p):
                cotas[r["FII"]] += 1
                gasto[r["FII"]] += p
                restante -= p
                comprou = True

    linhas = []
    for _, r in df.iterrows():
        q = cotas[r["FII"]]
        if q:
            linhas.append({
                "FII": r["FII"],
                "Setor": r["Setor"],
                "Cotas a Comprar": q,
                "Preço Atual (R$)": round(r["Preço Atual (R$)"], 2),
                "Valor (R$)": round(q * r["Preço Atual (R$)"], 2),
                "Renda Mensal Extra (R$)": round(q * r["Média Mensal (R$)"], 2),
            })
    return pd.DataFrame(linhas, columns=colunas)
