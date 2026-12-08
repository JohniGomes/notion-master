-- Migracao 15b: corrige o indice unico de budget_entries.
-- Rode no SQL Editor do Supabase, depois de migration_15_planejamento.sql.
--
-- O indice original usava coalesce(sub_item,'') direto no indice, mas o
-- upsert do PostgREST (ON CONFLICT (...)) precisa de um indice em colunas de
-- verdade. "NULLS NOT DISTINCT" exigiria Postgres 15+; para funcionar em
-- qualquer versao, a solucao e uma coluna gerada que normaliza sub_item NULL
-- para string vazia, e o indice/ON CONFLICT passam a usar essa coluna.

drop index if exists budget_entries_unica;

alter table budget_entries
  add column if not exists sub_item_norm text generated always as (coalesce(sub_item, '')) stored;

create unique index budget_entries_unica on budget_entries (ano, plano_nome, sub_item_norm, mes);
