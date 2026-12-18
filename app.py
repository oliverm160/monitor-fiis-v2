import json
from datetime import date
from pathlib import Path

import pandas as pd
import streamlit as st
import yfinance as yf

from analise import (
    alertas_fundo,
    alocacao_por_setor,
    calcular_score,
    metricas_dividendos,
    numero_magico,
    sugerir_aporte,
)

st.set_page_config(page_title="Monitor de FIIs", page_icon="🏢", layout="wide")
st.title("🏢 Monitor e Radar de Fundos Imobiliários")

ARQ_CARTEIRA = Path(__file__).with_name("carteira.json")
ARQ_FUNDOS = Path(__file__).with_name("fundos.json")

SETORES = ["Logística", "Papel (CRI)", "Shoppings", "Renda Urbana", "Lajes Corporativas",
           "Fiagro", "Híbrido", "Fundo de Fundos", "Outros"]

CARTEIRA_PADRAO = [
    {"Ticker": "GGRC11", "Cotas": 2, "Preco_Medio": 8.80},
    {"Ticker": "CPTS11", "Cotas": 15, "Preco_Medio": 8.40},
]

# Valor patrimonial por cota (VP) — ATUALIZE pelo relatório gerencial / informe mensal.
# A data indica quando o VP foi conferido; o app avisa quando estiver desatualizado.
FUNDOS_PADRAO = [
    {"Ticker": "HGLG11", "Setor": "Logística", "VP_Cota": 156.50},
    {"Ticker": "BTLG11", "Setor": "Logística", "VP_Cota": 103.80},
    {"Ticker": "XPLG11", "Setor": "Logística", "VP_Cota": 109.20},
    {"Ticker": "BRCO11", "Setor": "Logística", "VP_Cota": 118.40},
    {"Ticker": "GGRC11", "Setor": "Logística", "VP_Cota": 11.20},
    {"Ticker": "MXRF11", "Setor": "Papel (CRI)", "VP_Cota": 9.85},
    {"Ticker": "CPTS11", "Setor": "Papel (CRI)", "VP_Cota": 8.95},
    {"Ticker": "KNCR11", "Setor": "Papel (CRI)", "VP_Cota": 101.50},
    {"Ticker": "KNIP11", "Setor": "Papel (CRI)", "VP_Cota": 96.40},
    {"Ticker": "VGIA11", "Setor": "Fiagro", "VP_Cota": 9.45},
    {"Ticker": "VISC11", "Setor": "Shoppings", "VP_Cota": 124.80},
    {"Ticker": "XPML11", "Setor": "Shoppings", "VP_Cota": 112.90},
    {"Ticker": "HGBS11", "Setor": "Shoppings", "VP_Cota": 215.00},
    {"Ticker": "HGRU11", "Setor": "Renda Urbana", "VP_Cota": 126.30},
    {"Ticker": "TRXF11", "Setor": "Renda Urbana", "VP_Cota": 104.70},
]
for f in FUNDOS_PADRAO:
    f.setdefault("Atualizado_em", "2026-12-01")


def formatar_brl(valor):
    return f"R$ {valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")


# ==========================================
# PERSISTÊNCIA (antes a carteira sumia ao recarregar a página)
# ==========================================
def ler_json(caminho: Path, padrao):
    try:
        return json.loads(caminho.read_text(encoding="utf-8"))
    except (FileNotFoundError, json.JSONDecodeError):
        return [dict(x) for x in padrao]


def salvar_json(caminho: Path, dados):
    try:
        caminho.write_text(json.dumps(dados, ensure_ascii=False, indent=2), encoding="utf-8")
    except OSError:
        pass  # ambiente somente-leitura: use o backup em CSV da barra lateral


if "carteira" not in st.session_state:
    st.session_state.carteira = ler_json(ARQ_CARTEIRA, CARTEIRA_PADRAO)
if "fundos" not in st.session_state:
    st.session_state.fundos = ler_json(ARQ_FUNDOS, FUNDOS_PADRAO)


def salvar_carteira():
    salvar_json(ARQ_CARTEIRA, st.session_state.carteira)


def info_fundo(ticker):
    return next((f for f in st.session_state.fundos if f["Ticker"] == ticker), None)


# ==========================================
# BARRA LATERAL
# ==========================================
with st.sidebar:
    st.header("⚙️ Gerenciar Carteira")

    with st.form("form_adicionar", clear_on_submit=True):
        st.subheader("➕ Adicionar ou Atualizar FII")
        novo_ticker = st.text_input("Código do FII (ex: MXRF11)").upper().strip()
        novas_cotas = st.number_input("Quantidade de Cotas", min_value=1, step=1, value=1)
        novo_pm = st.number_input("Preço Médio (R$)", min_value=0.01, step=0.01, format="%.2f", value=10.00)
        novo_setor = st.selectbox("Setor (se o fundo não estiver no radar)", SETORES, index=len(SETORES) - 1)
        submitted = st.form_submit_button("Salvar FII", width="stretch")

        if submitted and novo_ticker:
            if not (len(novo_ticker) == 6 and novo_ticker.endswith("11")):
                st.warning("Código incomum para FII (o padrão é XXXX11). Salvo mesmo assim.")
            item = next((i for i in st.session_state.carteira if i["Ticker"] == novo_ticker), None)
            if item:
                item.update({"Cotas": int(novas_cotas), "Preco_Medio": float(novo_pm)})
            else:
                st.session_state.carteira.append(
                    {"Ticker": novo_ticker, "Cotas": int(novas_cotas), "Preco_Medio": float(novo_pm)}
                )
            if info_fundo(novo_ticker) is None:
                st.session_state.fundos.append(
                    {"Ticker": novo_ticker, "Setor": novo_setor, "VP_Cota": 0.0, "Atualizado_em": ""}
                )
                salvar_json(ARQ_FUNDOS, st.session_state.fundos)
            salvar_carteira()
            st.success(f"{novo_ticker} salvo!")

    if st.session_state.carteira:
        st.subheader("🗑️ Remover FII")
        fii_remover = st.selectbox("Selecione o fundo", [i["Ticker"] for i in st.session_state.carteira])
        if st.button("Remover Fundo", width="stretch"):
            st.session_state.carteira = [i for i in st.session_state.carteira if i["Ticker"] != fii_remover]
            salvar_carteira()
            st.rerun()

    st.subheader("💾 Backup da Carteira")
    st.download_button(
        "Baixar carteira (CSV)",
        pd.DataFrame(st.session_state.carteira).to_csv(index=False).encode("utf-8"),
        file_name=f"carteira_fiis_{date.today()}.csv",
        mime="text/csv",
        width="stretch",
    )
    arquivo = st.file_uploader("Restaurar carteira (CSV)", type="csv")
    if arquivo is not None and st.button("Importar CSV", width="stretch"):
        try:
            df_up = pd.read_csv(arquivo)
            df_up = df_up[["Ticker", "Cotas", "Preco_Medio"]]
            df_up["Ticker"] = df_up["Ticker"].astype(str).str.upper().str.strip()
            st.session_state.carteira = df_up.to_dict("records")
            salvar_carteira()
            st.rerun()
        except (KeyError, ValueError, pd.errors.ParserError):
            st.error("CSV inválido. Use as colunas: Ticker, Cotas, Preco_Medio.")

    st.divider()
    st.header("🎯 Filtros do Radar")
    pvp_maximo = st.slider("P/VP Máximo", 0.70, 1.15, 1.00, 0.01)
    dy_minimo = st.slider("DY Mínimo 12m (%)", 6.0, 15.0, 9.5, 0.5)
    meses_min = st.slider("Mín. de meses com provento (12m)", 0, 12, 11)
    preco_max_cota = st.number_input("Preço Máximo por Cota (R$)", min_value=5.0, max_value=500.0, value=250.0, step=5.0)


# ==========================================
# BUSCA DE DADOS (cache por ticker: adicionar 1 FII não rebaixa todos)
# ==========================================
@st.cache_data(ttl=3600, show_spinner=False)
def buscar_fii(ticker: str):
    """Retorna (preço atual, série de dividendos) ou (None, None) se falhar."""
    try:
        fii = yf.Ticker(f"{ticker}.SA")
        hist = fii.history(period="5d")
        preco = float(hist["Close"].iloc[-1]) if not hist.empty else None
        return preco, fii.dividends
    except Exception:
        return None, None


def montar_carteira(carteira):
    resumo, proventos, falhas = [], [], []
    for item in carteira:
        t, cotas, pm = item["Ticker"], int(item["Cotas"]), float(item["Preco_Medio"])
        preco, divs = buscar_fii(t)
        if preco is None:
            falhas.append(t)
            preco = pm  # sem cotação: usa o PM, mas avisa o usuário
        m = metricas_dividendos(divs, preco)
        for data, v in m["serie_12m"].items():
            proventos.append({"Mês": data.strftime("%Y-%m"), "FII": t, "Provento Recebido (R$)": round(v * cotas, 2)})

        fundo = info_fundo(t) or {}
        investido, atual = cotas * pm, cotas * preco
        resumo.append({
            "FII": t,
            "Setor": fundo.get("Setor", "Outros"),
            "Cotas": cotas,
            "Preço Médio (R$)": round(pm, 2),
            "Preço Atual (R$)": round(preco, 2),
            "Total Investido (R$)": round(investido, 2),
            "Saldo Atual (R$)": round(atual, 2),
            "Lucro/Prejuízo (R$)": round(atual - investido, 2),
            "Rentabilidade (%)": round((atual / investido - 1) * 100, 2) if investido else 0.0,
            "Proventos 12m (R$)": round(m["total_12m"] * cotas, 2),
            "Renda Mensal Média (R$)": round(m["media_mensal"] * cotas, 2),
            "DY 12m (%)": round(m["dy_12m"], 2),
            "Yield on Cost (%)": round(m["total_12m"] / pm * 100, 2) if pm else 0.0,
            "Nº Mágico": numero_magico(preco, m["media_mensal"]),
            "Falta p/ Nº Mágico": max(numero_magico(preco, m["media_mensal"]) - cotas, 0),
        })
    return pd.DataFrame(resumo), pd.DataFrame(proventos), falhas


def montar_radar(fundos):
    linhas = []
    hoje = pd.Timestamp.now()
    for f in fundos:
        preco, divs = buscar_fii(f["Ticker"])
        if preco is None:
            continue
        m = metricas_dividendos(divs, preco)
        vp = float(f.get("VP_Cota") or 0)
        p_vp = preco / vp if vp > 0 else 0.0
        atualizado = pd.to_datetime(f.get("Atualizado_em") or None, errors="coerce")
        vp_velho = pd.isna(atualizado) or (hoje - atualizado).days > 45
        linhas.append({
            "FII": f["Ticker"],
            "Setor": f["Setor"],
            "Preço Atual (R$)": round(preco, 2),
            "VP/Cota (R$)": round(vp, 2),
            "P/VP": round(p_vp, 2),
            "DY 12m (%)": round(m["dy_12m"], 2),
            "Média Mensal (R$)": round(m["media_mensal"], 4),
            "Meses Pagos": m["meses_pagos"],
            "Tendência Div. (%)": round(m["tendencia_pct"], 1),
            "Score": calcular_score(m["dy_12m"], p_vp, m["meses_pagos"], m["tendencia_pct"], m["cv"]),
            "Alertas": "; ".join(alertas_fundo(p_vp, m["meses_pagos"], m["tendencia_pct"], m["dy_12m"])
                                 + (["VP desatualizado"] if vp_velho else [])),
        })
    return pd.DataFrame(linhas)


# ==========================================
# ABAS
# ==========================================
aba_carteira, aba_radar, aba_aporte, aba_fundos = st.tabs(
    ["📊 Minha Carteira", "🎯 Radar de Compra", "🧮 Simulador de Aporte", "🗂️ Base de Fundos (VP)"]
)

with st.spinner("Buscando cotações e proventos..."):
    df_radar = montar_radar(st.session_state.fundos)
    if st.session_state.carteira:
        df_carteira, df_dividendos, falhas = montar_carteira(st.session_state.carteira)
    else:
        df_carteira, df_dividendos, falhas = pd.DataFrame(), pd.DataFrame(), []

# --- ABA 1: MINHA CARTEIRA ---
with aba_carteira:
    if df_carteira.empty:
        st.warning("Sua carteira está vazia. Use a barra lateral à esquerda para adicionar um FII.")
    else:
        if falhas:
            st.error(f"Sem cotação para: {', '.join(falhas)}. Usando o preço médio — confira o código.")

        total_investido = df_carteira["Total Investido (R$)"].sum()
        saldo_atual = df_carteira["Saldo Atual (R$)"].sum()
        renda_mensal = df_carteira["Renda Mensal Média (R$)"].sum()
        proventos_12m = df_carteira["Proventos 12m (R$)"].sum()

        c1, c2, c3, c4 = st.columns(4)
        c1.metric("💰 Total Investido", formatar_brl(total_investido))
        c2.metric("📈 Patrimônio Atual", formatar_brl(saldo_atual), formatar_brl(saldo_atual - total_investido))
        c3.metric("💵 Renda Mensal Média (12m)", formatar_brl(renda_mensal))
        c4.metric("📊 Yield on Cost Anual", f"{proventos_12m / total_investido * 100:.2f}%" if total_investido else "0.00%")

        # Retorno total = variação da cota + proventos recebidos (mais justo que só a cota)
        retorno_total = (saldo_atual - total_investido) + proventos_12m
        st.caption(
            f"Retorno total aproximado (valorização + proventos 12m): **{formatar_brl(retorno_total)}** "
            f"({retorno_total / total_investido * 100:.2f}% sobre o investido)."
            if total_investido else ""
        )

        st.divider()
        col_a, col_b = st.columns([2, 1])
        with col_a:
            st.subheader("💸 Proventos Recebidos (Últimos 12 Meses)")
            if not df_dividendos.empty:
                st.bar_chart(df_dividendos.pivot_table(
                    index="Mês", columns="FII", values="Provento Recebido (R$)", aggfunc="sum", fill_value=0
                ).sort_index())
            else:
                st.info("Ainda não há dados de dividendos disponíveis para os ativos informados.")
        with col_b:
            st.subheader("🧩 Diversificação por Setor")
            df_setor = alocacao_por_setor(df_carteira)
            st.dataframe(df_setor, hide_index=True, width="stretch")
            maior = df_carteira.sort_values("Saldo Atual (R$)", ascending=False).iloc[0]
            peso_maior = maior["Saldo Atual (R$)"] / saldo_atual * 100 if saldo_atual else 0
            if df_setor["Peso (%)"].max() > 50:
                st.warning(f"Mais de 50% em {df_setor.iloc[0]['Setor']}. Considere diversificar.")
            if peso_maior > 30 and len(df_carteira) > 1:
                st.warning(f"{maior['FII']} representa {peso_maior:.0f}% da carteira.")
            if len(df_carteira) < 5:
                st.info("Com menos de 5 FIIs o risco de um único fundo pesa muito na sua renda.")

        st.divider()
        st.subheader("📋 Detalhamento por Fundo")
        st.dataframe(df_carteira, width="stretch", hide_index=True)
        st.caption("**Nº Mágico** = cotas necessárias para que os proventos do mês comprem 1 cota nova sozinhos.")

# --- ABA 2: RADAR ---
with aba_radar:
    st.subheader("🔍 Oportunidades na Base de Fundos")
    st.markdown(
        f"P/VP até **{pvp_maximo:.2f}**, DY 12m ≥ **{dy_minimo:.1f}%**, "
        f"≥ **{meses_min}** meses pagos e cota até **{formatar_brl(preco_max_cota)}**."
    )
    if df_radar.empty:
        st.error("Não foi possível obter cotações agora. Tente novamente em alguns minutos.")
    else:
        setor_escolhido = st.selectbox("Filtrar por Setor:", ["Todos"] + sorted(df_radar["Setor"].unique()))
        df_f = df_radar[
            (df_radar["P/VP"] > 0) & (df_radar["P/VP"] <= pvp_maximo)
            & (df_radar["DY 12m (%)"] >= dy_minimo)
            & (df_radar["Meses Pagos"] >= meses_min)
            & (df_radar["Preço Atual (R$)"] <= preco_max_cota)
        ].copy()
        if setor_escolhido != "Todos":
            df_f = df_f[df_f["Setor"] == setor_escolhido]
        meus = {i["Ticker"] for i in st.session_state.carteira}
        df_f.insert(1, "Na Carteira", df_f["FII"].isin(meus).map({True: "✅", False: ""}))
        df_f = df_f.sort_values("Score", ascending=False)

        if df_f.empty:
            st.warning("Nenhum FII atendeu a todos os filtros. Afrouxe P/VP, DY ou meses pagos na barra lateral.")
        else:
            st.markdown("### 🏆 Top 3 pelos Seus Critérios")
            top3 = df_f.head(3)
            for col, (pos, (_, r)) in zip(st.columns(len(top3)), enumerate(top3.iterrows(), 1)):
                with col:
                    status = "Descontado 🟢" if r["P/VP"] < 0.98 else "Preço Justo 🟡"
                    st.info(
                        f"**{pos}º {r['FII']}** ({r['Setor']}) — Score **{r['Score']}**\n\n"
                        f"💵 **Cotação:** {formatar_brl(r['Preço Atual (R$)'])}\n\n"
                        f"⚖️ **P/VP:** {r['P/VP']:.2f} ({status})\n\n"
                        f"📈 **DY 12m:** {r['DY 12m (%)']:.2f}% | **Pagou:** {r['Meses Pagos']}/12 meses"
                        + (f"\n\n⚠️ {r['Alertas']}" if r["Alertas"] else "")
                    )
            st.divider()
            st.markdown("### 📊 Tabela Comparativa")
            st.dataframe(df_f, width="stretch", hide_index=True)
        with st.expander("Como o Score é calculado"):
            st.markdown(
                "- **DY 12m (40 pts)** — até 14% a.a.\n"
                "- **Desconto sobre o VP (25 pts)** — satura em P/VP 0,80; abaixo de 0,70 é tratado como risco.\n"
                "- **Consistência (20 pts)** — meses com provento nos últimos 12.\n"
                "- **Estabilidade (15 pts)** — penaliza proventos voláteis e queda nos últimos 6 meses."
            )
        st.caption(
            "⚠️ Triagem matemática, não recomendação. Antes de investir, leia o relatório gerencial "
            "(vacância, inadimplência, qualidade dos devedores, alavancagem)."
        )

# --- ABA 3: SIMULADOR DE APORTE ---
with aba_aporte:
    st.subheader("🧮 Quanto comprar de cada FII?")
    st.markdown(
        "Distribui o aporte entre os fundos que passam nos filtros do radar, priorizando **Score alto** "
        "e **setores com pouco peso** na sua carteira. Compra só cotas inteiras."
    )
    c1, c2 = st.columns(2)
    valor_aporte = c1.number_input("Valor do aporte (R$)", min_value=0.0, value=500.0, step=50.0)
    teto = c2.slider("Máximo em um único fundo (% do aporte)", 10, 100, 40, 5)

    if df_radar.empty:
        st.info("Sem dados de mercado no momento.")
    else:
        candidatos = df_radar[
            (df_radar["P/VP"] > 0) & (df_radar["P/VP"] <= pvp_maximo)
            & (df_radar["DY 12m (%)"] >= dy_minimo)
            & (df_radar["Meses Pagos"] >= meses_min)
            & (df_radar["Preço Atual (R$)"] <= preco_max_cota)
        ]
        pesos = {} if df_carteira.empty else dict(
            alocacao_por_setor(df_carteira)[["Setor", "Peso (%)"]].values
        )
        plano = sugerir_aporte(valor_aporte, candidatos, pesos, teto)
        if plano.empty:
            st.warning("Nenhum fundo cabe no aporte com os filtros atuais.")
        else:
            st.dataframe(plano, hide_index=True, width="stretch")
            gasto = plano["Valor (R$)"].sum()
            extra = plano["Renda Mensal Extra (R$)"].sum()
            k1, k2, k3 = st.columns(3)
            k1.metric("Valor utilizado", formatar_brl(gasto))
            k2.metric("Sobra", formatar_brl(valor_aporte - gasto))
            k3.metric("Renda mensal extra estimada", formatar_brl(extra))

# --- ABA 4: BASE DE FUNDOS ---
with aba_fundos:
    st.subheader("🗂️ Valor Patrimonial dos Fundos")
    st.markdown(
        "O P/VP depende do **VP por cota**, que muda todo mês. Atualize com o informe mensal do fundo "
        "(site da gestora, B3 ou CVM) e a data de conferência. Fundos com VP mais velho que 45 dias "
        "aparecem com o alerta *VP desatualizado* no radar. Inclua aqui novos FIIs para o radar analisar."
    )
    df_base = pd.DataFrame(st.session_state.fundos)
    editado = st.data_editor(
        df_base,
        num_rows="dynamic",
        width="stretch",
        hide_index=True,
        column_config={
            "Setor": st.column_config.SelectboxColumn(options=SETORES, required=True),
            "VP_Cota": st.column_config.NumberColumn("VP/Cota (R$)", min_value=0.0, format="%.2f"),
            "Atualizado_em": st.column_config.TextColumn("Atualizado em (AAAA-MM-DD)"),
        },
        key="editor_fundos",
    )
    if st.button("💾 Salvar base de fundos"):
        editado = editado.dropna(subset=["Ticker"])
        editado["Ticker"] = editado["Ticker"].astype(str).str.upper().str.strip()
        st.session_state.fundos = editado.fillna({"VP_Cota": 0.0, "Atualizado_em": "", "Setor": "Outros"}).to_dict("records")
        salvar_json(ARQ_FUNDOS, st.session_state.fundos)
        st.success("Base salva!")
        st.rerun()
