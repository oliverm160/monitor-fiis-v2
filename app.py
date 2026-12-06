import streamlit as st
import yfinance as yf
import pandas as pd

st.set_page_config(page_title="Monitor de FIIs", page_icon="🏢", layout="wide")

st.title("🏢 Minha Carteira de Fundos Imobiliários")

# ==========================================
# EDITE SUA CARTEIRA AQUI (Ticker, Cotas, Preço Médio)
# ==========================================
carteira = [
    {"Ticker": "GGRC11", "Cotas": 2, "Preco_Medio": 8,08},
    {"Ticker": "CPTS11", "Cotas": 1, "Preco_Medio": 6,93},
]

@st.cache_data(ttl=3600)
def carregar_dados(lista_fiis):
    resumo = []
    historico_dividendos = []

    for item in lista_fiis:
        ticker_b3 = item["Ticker"].upper().strip()
        ticker_yf = f"{ticker_b3}.SA"
        cotas = item["Cotas"]
        pm = item["Preco_Medio"]

        fii = yf.Ticker(ticker_yf)
        
        # Cotação atual
        hist_preco = fii.history(period="5d")
        preco_atual = float(hist_preco["Close"].iloc[-1]) if not hist_preco.empty else pm

        # Histórico de dividendos (últimos 12 meses)
        divs = fii.dividends
        ultimo_div = 0.0
        dy_12m = 0.0

        if divs is not None and not divs.empty:
            divs.index = divs.index.tz_localize(None)
            data_limite = pd.Timestamp.now() - pd.DateOffset(months=12)
            divs_12m = divs[divs.index >= data_limite]

            if not divs_12m.empty:
                ultimo_div = float(divs_12m.iloc[-1])
                total_div_12m = float(divs_12m.sum())
                dy_12m = (total_div_12m / preco_atual) * 100 if preco_atual > 0 else 0.0

                for data, valor_cota in divs_12m.items():
                    historico_dividendos.append({
                        "Mês": data.strftime("%Y-%m"),
                        "FII": ticker_b3,
                        "Provento Recebido (R$)": round(float(valor_cota) * cotas, 2)
                    })

        investido = cotas * pm
        atual = cotas * preco_atual
        lucro = atual - investido
        rentabilidade = ((atual / investido) - 1) * 100 if investido > 0 else 0.0
        renda_estimada_mes = cotas * ultimo_div

        resumo.append({
            "FII": ticker_b3,
            "Cotas": cotas,
            "Preço Médio (R$)": round(pm, 2),
            "Preço Atual (R$)": round(preco_atual, 2),
            "Total Investido (R$)": round(investido, 2),
            "Saldo Atual (R$)": round(atual, 2),
            "Lucro/Prejuízo (R$)": round(lucro, 2),
            "Rentabilidade (%)": round(rentabilidade, 2),
            "Último Div./Cota (R$)": round(ultimo_div, 2),
            "Renda Mensal Est. (R$)": round(renda_estimada_mes, 2),
            "DY 12m (%)": round(dy_12m, 2),
        })

    df_resumo = pd.DataFrame(resumo)
    df_divs = pd.DataFrame(historico_dividendos)
    return df_resumo, df_divs

with st.spinner("Buscando cotações e dividendos na B3..."):
    df_carteira, df_dividendos = carregar_dados(carteira)

# ==========================================
# RESUMO GERAL NO TOPO
# ==========================================
col1, col2, col3, col4 = st.columns(4)
total_investido = df_carteira["Total Investido (R$)"].sum()
saldo_atual = df_carteira["Saldo Atual (R$)"].sum()
lucro_total = saldo_atual - total_investido
renda_mensal = df_carteira["Renda Mensal Est. (R$)"].sum()

col1.metric("💰 Total Investido", f"R$ {total_investido:,.2f}")
col2.metric("📈 Patrimônio Atual", f"R$ {saldo_atual:,.2f}", f"R$ {lucro_total:,.2f}")
col3.metric("💵 Renda Mensal Estimada", f"R$ {renda_mensal:,.2f}")
col4.metric("📊 Yield on Cost Mensal", f"{(renda_mensal / total_investido * 100):.2f}%" if total_investido > 0 else "0.00%")

st.divider()

# ==========================================
# GRÁFICO DE DIVIDENDOS (ÚLTIMOS 12 MESES)
# ==========================================
st.subheader("💸 Histórico de Dividendos Recebidos (Últimos 12 Meses)")

if not df_dividendos.empty:
    tabela_grafico = df_dividendos.pivot_table(
        index="Mês",
        columns="FII",
        values="Provento Recebido (R$)",
        aggfunc="sum",
        fill_value=0
    ).sort_index()
st.bar_chart(tabela_grafico)
    
    total_recebido_12m = df_dividendos["Provento Recebido (R$)"].sum()
    st.caption(f"Total acumulado em proventos nos últimos 12 meses (baseado na sua quantidade atual de cotas): R$ {total_recebido_12m:,.2f}")
else:
    st.info("Ainda não há dados de dividendos disponíveis para os ativos informados.")

st.divider()

# ==========================================
# TABELA DETALHADA DA CARTEIRA
# ==========================================
st.subheader("📋 Detalhamento por Fundo")
st.dataframe(df_carteira, use_container_width=True, hide_index=True)
