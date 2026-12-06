import streamlit as st
import yfinance as yf
import pandas as pd
import json
import os

st.set_page_config(page_title="Monitor de FIIs", layout="wide")
st.title("Minha Carteira de Fundos Imobiliários")

ARQUIVO_DADOS = "carteira.json"

def carregar_carteira():
    if os.path.exists(ARQUIVO_DADOS):
        with open(ARQUIVO_DADOS, "r") as f:
            return json.load(f)
    return {"GGRC11": 2, "CPTS11": 1}

def salvar_carteira(dados):
    with open(ARQUIVO_DADOS, "w") as f:
        json.dump(dados, f, indent=4)

if "carteira" not in st.session_state:
    st.session_state.carteira = carregar_carteira()

# --- BARRA LATERAL: CAMPOS E BOTÕES ---
st.sidebar.header("Gerenciar Carteira")

with st.sidebar.form("form_adicionar", clear_on_submit=True):
    st.subheader("Adicionar ou Atualizar Fundo")
    novo_ticker = st.text_input("Código do Fundo (ex: MXRF11)").upper().strip()
    nova_qtd = st.number_input("Quantidade de Cotas", min_value=1, step=1, value=10)
    botao_salvar = st.form_submit_button("Salvar na Carteira")

    if botao_salvar and novo_ticker:
        ticker_limpo = novo_ticker.replace(".SA", "")
        st.session_state.carteira[ticker_limpo] = int(nova_qtd)
        salvar_carteira(st.session_state.carteira)
        st.rerun()

if st.session_state.carteira:
    st.sidebar.divider()
    st.sidebar.subheader("Remover Fundo")
    fundo_remover = st.sidebar.selectbox("Escolha o fundo:", list(st.session_state.carteira.keys()))
    if st.sidebar.button("Remover Selecionado"):
        del st.session_state.carteira[fundo_remover]
        salvar_carteira(st.session_state.carteira)
        st.rerun()

# --- PAINEL PRINCIPAL ---
dados_carteira = []
valor_total = 0.0
renda_mensal_total = 0.0

for ticker, quantidade in st.session_state.carteira.items():
    fundo = yf.Ticker(f"{ticker}.SA")
    dados = fundo.history(period="5d")
    dividendos = fundo.dividends

    if not dados.empty:
        preco = float(dados["Close"].iloc[-1])
        valor_ativo = preco * quantidade
        valor_total += valor_ativo

        ultimo_div = float(dividendos.iloc[-1]) if not dividendos.empty else 0.0
        provento_recebido = ultimo_div * quantidade
        renda_mensal_total += provento_recebido
        dy_mensal = (ultimo_div / preco * 100) if preco > 0 else 0.0

        dados_carteira.append({
            "Ticker": ticker,
            "Cotas": quantidade,
            "Preço Atual (R$)": round(preco, 2),
            "Últ. Dividendo (R$)": round(ultimo_div, 2),
            "DY Mensal (%)": round(dy_mensal, 2),
            "Renda Mensal (R$)": round(provento_recebido, 2),
            "Patrimônio (R$)": round(valor_ativo, 2)
        })
    else:
        st.warning(f"Não foi possível encontrar cotação para {ticker}.")

if dados_carteira:
    df = pd.DataFrame(dados_carteira)
    df["% Carteira"] = round((df["Patrimônio (R$)"] / valor_total) * 100, 1)

    # Cards de resumo lado a lado
    col1, col2, col3 = st.columns(3)
    col1.metric(label="Patrimônio Total", value=f"R$ {valor_total:,.2f}")
    col2.metric(label="Renda Mensal Estimada", value=f"R$ {renda_mensal_total:,.2f}")
    dy_geral = (renda_mensal_total / valor_total * 100) if valor_total > 0 else 0.0
    col3.metric(label="Yield Médio da Carteira", value=f"{dy_geral:.2f}% / mês")

    st.divider()
    st.dataframe(df, use_container_width=True, hide_index=True)
else:
    st.info("Sua carteira está vazia. Adicione um fundo na barra lateral à esquerda.")