import type { SupabaseClient } from "@supabase/supabase-js";
import type { InstagramConta, InstagramMetric } from "@/lib/supabase/types";

type SB = SupabaseClient;

export async function listInstagramMetrics(supabase: SB): Promise<InstagramMetric[]> {
  const { data, error } = await supabase
    .from("instagram_metrics")
    .select("*")
    .order("data_referencia", { ascending: false });
  if (error) throw error;
  return data ?? [];
}

export type NewInstagramMetric = {
  conta: InstagramConta;
  data_referencia: string;
  seguidores_total?: number | null;
  seguidores_ganhos?: number | null;
  alcance?: number | null;
  interacoes?: number | null;
  posts_publicados?: number | null;
  observacao?: string | null;
};

// upsert por (conta, data_referencia): lançar de novo na mesma data corrige em vez de duplicar.
export async function upsertInstagramMetric(supabase: SB, input: NewInstagramMetric, userId: string) {
  const { data, error } = await supabase
    .from("instagram_metrics")
    .upsert(
      { ...input, created_by: userId, updated_at: new Date().toISOString() },
      { onConflict: "conta,data_referencia" }
    )
    .select()
    .single();
  if (error) throw error;
  return data as InstagramMetric;
}

export async function deleteInstagramMetric(supabase: SB, id: string) {
  const { error } = await supabase.from("instagram_metrics").delete().eq("id", id);
  if (error) throw error;
}
