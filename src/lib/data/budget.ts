import type { SupabaseClient } from "@supabase/supabase-js";
import type { BudgetEntry } from "@/lib/supabase/types";

type SB = SupabaseClient;

// O Supabase devolve no maximo 1000 linhas por chamada; paginar por seguranca
// (varios anos com muitas contas/sub-itens podem passar disso no futuro).
export async function listBudgetEntries(supabase: SB): Promise<BudgetEntry[]> {
  const linhas: BudgetEntry[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("budget_entries")
      .select("*")
      .order("ano", { ascending: true })
      .order("plano_nome", { ascending: true })
      .range(from, from + 999);
    if (error) throw error;
    linhas.push(...((data ?? []) as BudgetEntry[]));
    if (!data || data.length < 1000) return linhas;
  }
}

export type NewBudgetEntry = {
  ano: number;
  plano_codigo: number | null;
  plano_nome: string;
  sub_item: string | null;
  mes: number;
  valor: number;
};

// upsert por (ano, plano_nome, sub_item, mes): editar a mesma celula corrige em vez de duplicar.
export async function upsertBudgetEntry(supabase: SB, input: NewBudgetEntry, userId: string): Promise<BudgetEntry> {
  const { data, error } = await supabase
    .from("budget_entries")
    .upsert(
      { ...input, created_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "ano,plano_nome,sub_item_norm,mes" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as BudgetEntry;
}

export async function deleteBudgetAccount(supabase: SB, ano: number, planoNome: string, subItem: string | null) {
  let query = supabase.from("budget_entries").delete().eq("ano", ano).eq("plano_nome", planoNome);
  query = subItem == null ? query.is("sub_item", null) : query.eq("sub_item", subItem);
  const { error } = await query;
  if (error) throw error;
}

// Exclui a conta inteira (linha principal + todas as subdivisoes) de um ano.
export async function deleteBudgetAccountAll(supabase: SB, ano: number, planoNome: string) {
  const { error } = await supabase.from("budget_entries").delete().eq("ano", ano).eq("plano_nome", planoNome);
  if (error) throw error;
}

export async function deleteBudgetYear(supabase: SB, ano: number) {
  const { error } = await supabase.from("budget_entries").delete().eq("ano", ano);
  if (error) throw error;
}

// Copia as contas de um ano para outro (ponto de partida para o planejamento
// do ano seguinte, no mesmo formato). comValores=false traz so a estrutura
// das contas/subdivisoes, zerada. Nao sobrescreve o ano de destino se ele ja
// tiver lancamentos.
export async function copyBudgetYear(
  supabase: SB,
  anoOrigem: number,
  anoDestino: number,
  userId: string,
  comValores: boolean
) {
  const { data: existentes, error: errExist } = await supabase
    .from("budget_entries")
    .select("id")
    .eq("ano", anoDestino)
    .limit(1);
  if (errExist) throw errExist;
  if (existentes && existentes.length > 0) {
    throw new Error(`O ano ${anoDestino} já tem lançamentos — copie manualmente ou remova-os antes.`);
  }

  const origem = await listBudgetEntries(supabase);
  const linhas = origem.filter((l) => l.ano === anoOrigem);
  if (linhas.length === 0) throw new Error(`Não há lançamentos em ${anoOrigem} para copiar.`);

  const novas = linhas.map((l) => ({
    ano: anoDestino,
    plano_codigo: l.plano_codigo,
    plano_nome: l.plano_nome,
    sub_item: l.sub_item,
    mes: l.mes,
    valor: comValores ? l.valor : 0,
    created_by: userId,
  }));
  const { error } = await supabase.from("budget_entries").insert(novas);
  if (error) throw error;
}
