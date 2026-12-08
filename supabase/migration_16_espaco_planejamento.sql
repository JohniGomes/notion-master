-- Migracao 16: espaco proprio "Planejamento" (sai do Painel Gerencial)
-- Rode no SQL Editor do Supabase, depois de migration_15b_planejamento_fix_unique.sql.

insert into spaces (name, kind, is_default, created_by)
select 'Planejamento', 'planejamento', true, p.id
from profiles p
where lower(p.email) = 'jmichael@masterregularizacaoimobiliaria.com'
  and not exists (select 1 from spaces where kind = 'planejamento')
limit 1;
