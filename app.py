import streamlit as st
import yfinance as yf
import pandas as pd

st.set_page_config(page_title="Monitor de FIIs", page_icon="🏢", layout="wide")

st.title("🏢 Minha Carteira de Fundos Imobiliários")

def formatar_brl(valor):
    return f"R$ {valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

# ==========================================
# INICIALIZA A CARTEIRA PADRÃO NA MEMÓRIA
# ==========================================
if "carteira" not in st.session_state:
    st.session_state.carteira = [
        {"Ticker": "GGRC11", "Cotas": 2, "Preco_Medio": 8.80},
        {"Ticker": "CPTS11", "Cotas": 15, "Preco_Medio": 8.40},
        # Você pode adicionar seus outros FIIs fixos aqui (ex: HGLG11, MXRF11, VISC11)
    ]

# ==========================================
# BARRA LATERAL (ADICIONAR / EDITAR / REMOVER)
# ==========================================
with st.sidebar:
    st.header("⚙️ Gerenciar Carteira")
    
    with st.form("form_adicionar", clear_on_submit=True):
        st.subheader("➕ Adicionar ou Atualizar FII")
        novo_ticker = st.text_input("Código do FII (ex: MXRF11)").upper().strip()
        novas_cotas = st.number_input("Quantidade de Cotas", min_value=1, step=1, value=1)
        novo_pm = st.number_input("Preço Médio (R$)", min_value=0.01, step=0.01, format="%.2f", value=10.00)
        submitted = st.form_submit_button("Salvar FII", use_container_width=True)
        
        if submitted and novo_ticker:
            encontrado = False
            for item in st.session_state.carteira:
                if item["Ticker"] == novo_ticker:
                    item["Cotas"] = int(novas_cotas)
                    item["Preco_Medio"] = float(novo_pm)
                    encontrado = True
                    break
            if not encontrado:
                st.session_state.carteira.append({
                    "Ticker": novo_ticker,
                    "Cotas": int(novas_cotas),
                    "Preco_Medio": float(novo_pm)
                })
            st.success(f"{novo_ticker} salvo!")

    st.divider()

    if st.session_state.carteira:
        st.subheader("🗑️ Remover FII")
        tickers_atuais = [item["Ticker"] for item in st.session_state.carteira]
        fii_remover = st.selectbox("Selecione o fundo", tickers_atuais)
        if st.button("Remover Fundo", use_container_width=True):
            st.session_state.carteira = [
                item for item in st.session_state.carteira if item["Ticker"] != fii_remover
            ]
            st.rerun()

# ==========================================
# BUSCA DE DADOS E DIVIDENDOS NA B3
# ==========================================
@st.cache_data(ttl=3600)
def carregar_dados(lista_fiis):
    resumo = []
    historico_dividendos = []

    for item in lista_fiis:
        ticker_b3 = item["Ticker"].upper().strip()
        ticker_yf = f"{ticker_b3}.SA"
        cotas = item["Cotas"]
        pm = item["Preco_Medio"]

        try:
            fii = yf.Ticker(ticker_yf)
            hist_preco = fii.history(period="5d")
            preco_atual = float(hist_preco["Close"].iloc[-1]) if not hist_preco.empty else pm
            divs = fii.dividends
        except Exception:
            preco_atual = pm
            divs = None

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

    return pd.DataFrame(resumo), pd.DataFrame(historico_dividendos)

if not st.session_state.carteira:
    st.warning("Sua carteira está vazia. Use a barra lateral à esquerda para adicionar um FII.")
    st.stop()

with st.spinner("Buscando cotações e dividendos na B3..."):
    df_carteira, df_dividendos = carregar_dados(st.session_state.carteira)

# ==========================================
# RESUMO GERAL NO TOPO
# ==========================================
col1, col2, col3, col4 = st.columns(4)
total_investido = df_carteira["Total Investido (R$)"].sum()
saldo_atual = df_carteira["Saldo Atual (R$)"].sum()
lucro_total = saldo_atual - total_investido
renda_mensal = df_carteira["Renda Mensal Est. (R$)"].sum()

col1.metric("💰 Total Investido", formatar_brl(total_investido))
col2.metric("📈 Patrimônio Atual", formatar_brl(saldo_atual), formatar_brl(lucro_total))
col3.metric("💵 Renda Mensal Estimada", formatar_brl(renda_mensal))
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
    st.caption(f"Total acumulado em proventos nos últimos 12 meses (baseado na quantidade atual de cotas): {formatar_brl(total_recebido_12m)}")
else:
    st.info("Ainda não há dados de dividendos disponíveis para os ativos informados.")

st.divider()

# ==========================================
# TABELA DETALHADA DA CARTEIRA
# ==========================================
st.subheader("📋 Detalhamento por Fundo")
st.dataframe(df_carteira, use_container_width=True, hide_index=True)
# ==========================================
st.subheader("📋 Detalhamento por Fundo")
st.dataframe(df_carteira, use_container_width=True, hide_index=True)
