-- Última cotação de cada fundo (gravada pelo job diário no servidor)
create table public.quotes (
  ticker text primary key check (ticker ~ '^[A-Z]{4}1[1-3]$'),
  price numeric(14,4) not null check (price > 0),
  source text not null,
  updated_at timestamptz not null default now()
);
alter table public.quotes enable row level security;
create policy "quotes: leitura para logados" on public.quotes for select to authenticated using (true);
grant select on public.quotes to authenticated;

-- Provento mensal estimado por cota, a partir do informe mensal da CVM (DY do mês x VP)
create table public.fund_dividends (
  ticker text not null check (ticker ~ '^[A-Z]{4}1[1-3]$'),
  ref_month date not null,
  per_share numeric(14,6) not null,
  primary key (ticker, ref_month)
);
alter table public.fund_dividends enable row level security;
create policy "fund_dividends: leitura para logados" on public.fund_dividends for select to authenticated using (true);
grant select on public.fund_dividends to authenticated;
