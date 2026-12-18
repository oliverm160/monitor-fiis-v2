-- Dados do informe mensal da CVM usados nas recomendações:
-- tamanho do fundo, número de cotistas (liquidez) e VP de 12 meses antes (preservação do patrimônio)
alter table public.funds
  add column net_worth numeric(18,2),
  add column shareholders integer,
  add column vp_12m_ago numeric(14,4);
