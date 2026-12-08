-- Migracao 15: aba de Planejamento (orcado vs executado)
-- Rode no SQL Editor do Supabase, depois de migration_14_instagram_metricas.sql.
--
-- Uma linha por conta/mes/ano planejado. "Executado" nao fica guardado aqui:
-- e calculado na hora comparando plano_codigo com shop9_contas (mesma lógica
-- de agrupamento que o dashboard Financeiro ja usa em src/lib/ai/metrics.ts).
-- plano_codigo fica nulo quando a conta do orcamento nao tem correspondente
-- numerico no Shop9 (ex.: "Patrocinio", "13º Salario") - nesses casos o
-- comparativo com o executado simplesmente nao aparece.

create table budget_entries (
  id uuid primary key default gen_random_uuid(),
  ano int not null,
  plano_codigo int,
  plano_nome text not null,
  -- Subdivisao opcional dentro da mesma conta (ex.: "13 - Publicidade e
  -- propaganda" com sub-itens "PLACART" e "VIDEO INSTAGRAM"). Nula na linha-base.
  sub_item text,
  mes int not null check (mes between 1 and 12),
  valor numeric not null default 0,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index budget_entries_unica on budget_entries (ano, plano_nome, coalesce(sub_item, ''), mes);
create index on budget_entries (ano, plano_codigo);

alter table budget_entries enable row level security;
create policy "authenticated full access" on budget_entries for all
  using (auth.uid() is not null) with check (auth.uid() is not null);
