import pandas as pd

from analise import calcular_score, metricas_dividendos, numero_magico, sugerir_aporte

HOJE = pd.Timestamp("2026-12-15")


def serie(valores, tz=None):
    idx = pd.date_range(end="2026-12-10", periods=len(valores), freq="MS", tz=tz) + pd.Timedelta(days=9)
    return pd.Series(valores, index=idx)


def test_metricas_regular():
    m = metricas_dividendos(serie([0.10] * 12), preco=10.0, hoje=HOJE)
    assert m["meses_pagos"] == 12
    assert round(m["dy_12m"], 2) == 12.0
    assert round(m["media_mensal"], 2) == 0.10
    assert m["cv"] == 0


def test_metricas_aceita_indice_com_e_sem_fuso():
    a = metricas_dividendos(serie([0.1] * 12, tz="America/Sao_Paulo"), 10.0, HOJE)
    b = metricas_dividendos(serie([0.1] * 12), 10.0, HOJE)
    assert a["dy_12m"] == b["dy_12m"]


def test_metricas_vazio():
    assert metricas_dividendos(None, 10.0, HOJE)["dy_12m"] == 0.0


def test_tendencia_de_queda():
    m = metricas_dividendos(serie([0.12] * 6 + [0.08] * 6), 10.0, HOJE)
    assert m["tendencia_pct"] < -30


def test_score_penaliza_pvp_muito_baixo_e_irregularidade():
    bom = calcular_score(12, 0.90, 12, 0, 0.05)
    armadilha = calcular_score(12, 0.60, 12, 0, 0.05)
    irregular = calcular_score(12, 0.90, 7, -25, 0.6)
    assert bom > armadilha
    assert bom > irregular


def test_numero_magico():
    assert numero_magico(10.0, 0.10) == 100
    assert numero_magico(10.0, 0) == 0


def test_sugerir_aporte_respeita_valor_e_cotas_inteiras():
    cand = pd.DataFrame([
        {"FII": "AAAA11", "Setor": "Logística", "Preço Atual (R$)": 100.0, "Score": 80, "Média Mensal (R$)": 0.9},
        {"FII": "BBBB11", "Setor": "Papel (CRI)", "Preço Atual (R$)": 10.0, "Score": 75, "Média Mensal (R$)": 0.1},
    ])
    plano = sugerir_aporte(500, cand, {"Logística": 100.0}, max_por_fundo_pct=60)
    assert plano["Valor (R$)"].sum() <= 500
    assert (plano["Cotas a Comprar"] % 1 == 0).all()
    # Papel tem 0% na carteira e recebe prioridade de diversificação
    assert plano.iloc[0]["FII"] == "BBBB11"


def test_score_fica_entre_0_e_100():
    assert 0 <= calcular_score(0, 2.0, 0, -100, 5) <= 100
    assert 0 <= calcular_score(30, 0.8, 12, 10, 0) <= 100
