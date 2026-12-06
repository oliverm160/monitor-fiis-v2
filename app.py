import streamlit as st
import yfinance as yf
import pandas as pd

st.set_page_config(page_title="Monitor de FIIs", page_icon="🏢", layout="wide")

st.title("🏢 Monitor e Radar de Fundos Imobiliários")

def formatar_brl(valor):
    return f"R$ {valor:,.2f}".replace(",", "X").replace(".", ",").replace("X", ".")

# ==========================================
# INICIALIZA A CARTEIRA PADRÃO NA MEMÓRIA
# ==========================================
if "carteira" not in st.session_state:
    st.session_state.carteira = [
        {"Ticker": "GGRC11", "Cotas": 2, "Preco_Medio": 8.80},
        {"Ticker": "CPTS11", "Cotas": 15, "Preco_Medio": 8.40},
    ]

# Lista base de FIIs consolidados na B3 para o Radar analisar
LISTA_RADAR_B3 = [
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

    if st.session_state.carteira:
        st.subheader("🗑️ Remover FII")
        tickers_atuais = [item["Ticker"] for item in st.session_state.carteira]
        fii_remover = st.selectbox("Selecione o fundo", tickers_atuais)
        if st.button("Remover Fundo", use_container_width=True):
            st.session_state.carteira = [
                item for item in st.session_state.carteira if item["Ticker"] != fii_remover
            ]
            st.rerun()

    st.divider()
    st.header("🎯 Filtros do Radar")
    pvp_maximo = st.slider("P/VP Máximo (Desconto)", 0.70, 1.15, 1.00, 0.01)
    dy_minimo = st.slider("DY Mínimo 12m (%)", 6.0, 15.0, 9.5, 0.5)
    preco_max_cota = st.number_input("Preço Máximo por Cota (R$)", min_value=5.0, max_value=500.0, value=250.0, step=5.0)

# ==========================================
# FUNÇÕES DE BUSCA DE DADOS
# ==========================================
@st.cache_data(ttl=3600)
def carregar_dados_carteira(lista_fiis):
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

@st.cache_data(ttl=3600)
def analisar_radar_mercado(lista_radar):
    oportunidades = []
    data_limite = pd.Timestamp.now() - pd.DateOffset(months=12)

    for ativo in lista_radar:
        ticker = ativo["Ticker"]
        setor = ativo["Setor"]
        vp = ativo["VP_Cota"]
        
        try:
            fii = yf.Ticker(f"{ticker}.SA")
            hist = fii.history(period="5d")
            if hist.empty:
                continue
            preco = float(hist["Close"].iloc[-1])
            divs = fii.dividends
            
            dy_12m = 0.0
            ultimo_div = 0.0
            if divs is not None and not divs.empty:
                divs.index = divs.index.tz_localize(None)
                divs_12m = divs[divs.index >= data_limite]
                if not divs_12m.empty:
                    ultimo_div = float(divs_12m.iloc[-1])
                    dy_12m = (float(divs_12m.sum()) / preco) * 100
            
            p_vp = preco / vp if vp > 0 else 0
            
            # Cálculo simples de pontuação (Score de Oportunidade)
            # Quanto menor o P/VP e maior o DY, maior a nota
            desconto_pct = (1 - p_vp) * 100
            score = round(dy_12m + (desconto_pct * 0.5), 1)

            oportunidades.append({
                "FII": ticker,
                "Setor": setor,
                "Preço Atual (R$)": round(preco, 2),
                "Valor Patrimonial (R$)": round(vp, 2),
                "P/VP": round(p_vp, 2),
                "Último Div. (R$)": round(ultimo_div, 2),
                "DY 12m (%)": round(dy_12m, 2),
                "Score": score
            })
        except Exception:
            continue

    return pd.DataFrame(oportunidades)

# ==========================================
# CRIAÇÃO DAS ABAS DO APLICATIVO
# ==========================================
aba_carteira, aba_radar = st.tabs(["📊 Minha Carteira", "🎯 Radar de Compra (Sugestões)"])

# --- ABA 1: MINHA CARTEIRA ---
with aba_carteira:
    if not st.session_state.carteira:
        st.warning("Sua carteira está vazia. Use a barra lateral à esquerda para adicionar um FII.")
    else:
        with st.spinner("Buscando cotações da sua carteira..."):
            df_carteira, df_dividendos = carregar_dados_carteira(st.session_state.carteira)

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
        st.subheader("💸 Histórico de Dividendos Recebidos (Últimos 12 Meses)")

        if not df_dividendos.empty:
            tabela_grafico = df_dividendos.pivot_table(
                index="Mês", columns="FII", values="Provento Recebido (R$)", aggfunc="sum", fill_value=0
            ).sort_index()
            st.bar_chart(tabela_grafico)
        else:
            st.info("Ainda não há dados de dividendos disponíveis para os ativos informados.")

        st.divider()
        st.subheader("📋 Detalhamento por Fundo")
        st.dataframe(df_carteira, use_container_width=True, hide_index=True)

# --- ABA 2: RADAR DE SUGESTÕES ---
with aba_radar:
    st.subheader("🔍 Oportunidades Encontradas na B3")
    st.markdown(
        f"Exibindo fundos consolidados com **P/VP até {pvp_maximo:.2f}**, "
        f"**DY 12m mínimo de {dy_minimo:.1f}%** e **cota até {formatar_brl(preco_max_cota)}**."
    )

    with st.spinner("Analisando preços e dividendos dos principais FIIs..."):
        df_radar = analisar_radar_mercado(LISTA_RADAR_B3)

    if not df_radar.empty:
        # Filtro por setor opcional
        setores_disponiveis = ["Todos"] + sorted(df_radar["Setor"].unique().tolist())
        setor_escolhido = st.selectbox("Filtrar por Setor:", setores_disponiveis)

        # Aplica os critérios definidos pelo usuário na barra lateral
        df_filtrado = df_radar[
            (df_radar["P/VP"] <= pvp_maximo) &
            (df_radar["DY 12m (%)"] >= dy_minimo) &
            (df_radar["Preço Atual (R$)"] <= preco_max_cota)
        ].copy()

        if setor_escolhido != "Todos":
            df_filtrado = df_filtrado[df_filtrado["Setor"] == setor_escolhido]

        # Ordena do melhor Score para o menor
        df_filtrado = df_filtrado.sort_values(by="Score", ascending=False)

        if df_filtrado.empty:
            st.warning("Nenhum FII atendeu a todos os filtros atuais. Tente aumentar o P/VP máximo ou reduzir o DY mínimo na barra lateral.")
        else:
            # Destaca os 3 melhores fundos no topo em cartões
            st.markdown("### 🏆 Top 3 Oportunidades Pelos Seus Critérios")
            top3 = df_filtrado.head(3)
            cols_top = st.columns(len(top3))
            
            for idx, (_, row) in enumerate(top3.iterrows()):
                with cols_top[idx]:
                    status_pvp = "Descontado 🟢" if row["P/VP"] < 0.98 else "Preço Justo 🟡"
                    st.info(
                        f"**{idx+1}º {row['FII']}** ({row['Setor']})\n\n"
                        f"💵 **Cotação:** {formatar_brl(row['Preço Atual (R$)'])}\n\n"
                        f"⚖️ **P/VP:** {row['P/VP']:.2f} ({status_pvp})\n\n"
                        f"📈 **DY 12m:** {row['DY 12m (%)']:.2f}% | **Últ. Div:** {formatar_brl(row['Último Div. (R$)'])}"
                    )

            st.divider()
            st.markdown("### 📊 Tabela Comparativa Completa")
            st.dataframe(df_filtrado, use_container_width=True, hide_index=True)
            
            st.caption(
                "⚠️ **Nota:** Este painel realiza uma triagem matemática baseada em preço atual, valor patrimonial e histórico de dividendos. "
                "Antes de investir, verifique sempre o relatório gerencial do fundo (vacância, inadimplência e qualidade dos devedores)."
            )
