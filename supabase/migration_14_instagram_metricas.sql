-- Migracao 14: metricas do Instagram (Master Regularizacao + Master Assessoria Imobiliaria)
-- Rode no SQL Editor do Supabase, depois de migration_13_catalogo_novo.sql.
--
-- Lancamento manual por enquanto: a automacao via Instagram Graph API exige
-- conta profissional vinculada a uma Pagina do Facebook + token, ainda nao
-- configurados. A coluna "origem" ja deixa o terreno pronto para os dois
-- formatos (manual / api) conviverem quando a automacao existir.

create table instagram_metrics (
  id uuid primary key default gen_random_uuid(),
  conta text not null check (conta in ('regularizacao', 'financiamentos')),
  data_referencia date not null,
  seguidores_total int,
  seguidores_ganhos int,
  alcance int,
  interacoes int,
  posts_publicados int,
  observacao text,
  origem text not null default 'manual' check (origem in ('manual', 'api')),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (conta, data_referencia)
);

create index on instagram_metrics (conta, data_referencia desc);

alter table instagram_metrics enable row level security;
create policy "authenticated full access" on instagram_metrics for all
  using (auth.uid() is not null) with check (auth.uid() is not null);
