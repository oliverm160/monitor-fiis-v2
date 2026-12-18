-- Base de fundos: leitura para usuários logados; escrita só pelo servidor (service role)
create table public.funds (
  ticker text primary key check (ticker ~ '^[A-Z]{4}1[1-3]$'),
  name text,
  cnpj text,
  sector text not null default 'Outros',
  vp_per_share numeric(14,4),
  vp_ref_date date,
  in_radar boolean not null default true,
  updated_at timestamptz not null default now()
);
alter table public.funds enable row level security;
create policy "funds: leitura para logados" on public.funds
  for select to authenticated using (true);
grant select on public.funds to authenticated;

-- Carteira: cada usuário vê e altera só as próprias posições
create table public.holdings (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references auth.users(id) on delete cascade,
  ticker text not null check (ticker ~ '^[A-Z0-9]{4,6}$'),
  quantity integer not null check (quantity > 0),
  avg_price numeric(14,4) not null check (avg_price > 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (user_id, ticker)
);
create index holdings_user_id_idx on public.holdings (user_id);
alter table public.holdings enable row level security;
create policy "holdings: ver as próprias" on public.holdings
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "holdings: inserir as próprias" on public.holdings
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "holdings: alterar as próprias" on public.holdings
  for update to authenticated using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "holdings: remover as próprias" on public.holdings
  for delete to authenticated using ((select auth.uid()) = user_id);
grant select, insert, update, delete on public.holdings to authenticated;

-- Fundos iniciais do radar (VP é preenchido automaticamente pela CVM)
insert into public.funds (ticker, sector) values
  ('HGLG11','Logística'),('BTLG11','Logística'),('XPLG11','Logística'),('BRCO11','Logística'),
  ('GGRC11','Logística'),('LVBI11','Logística'),('MXRF11','Papel (CRI)'),('CPTS11','Papel (CRI)'),
  ('KNCR11','Papel (CRI)'),('KNIP11','Papel (CRI)'),('KNSC11','Papel (CRI)'),('RECR11','Papel (CRI)'),
  ('IRDM11','Papel (CRI)'),('VGIA11','Fiagro'),('VISC11','Shoppings'),('XPML11','Shoppings'),
  ('HGBS11','Shoppings'),('HSML11','Shoppings'),('HGRU11','Renda Urbana'),('TRXF11','Renda Urbana'),
  ('KNRI11','Híbrido'),('HGRE11','Lajes Corporativas'),('PVBI11','Lajes Corporativas'),('JSRE11','Lajes Corporativas'),
  ('BCFF11','Fundo de Fundos'),('KFOF11','Fundo de Fundos');
