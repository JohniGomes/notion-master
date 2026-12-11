"use client";

import { useMemo, useState } from "react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { createClient } from "@/lib/supabase/client";
import { upsertInstagramMetric, deleteInstagramMetric, type NewInstagramMetric } from "@/lib/data/instagram";
import type { InstagramConta, InstagramMetric } from "@/lib/supabase/types";
import { C, DashHeader, Delta, MiniStats, Panel, StatCard } from "@/components/dashboards/theme";

const CONTAS: { id: InstagramConta; nome: string; cor: string }[] = [
  { id: "regularizacao", nome: "Master Regularização", cor: C.brown },
  { id: "financiamentos", nome: "Master Assessoria Imobiliária", cor: C.gold },
];

const num = (v: number | null | undefined) => (v == null ? "—" : v.toLocaleString("pt-BR"));
const dataBR = (iso: string) => iso.split("-").reverse().join("/");

const campoVazio: NewInstagramMetric = {
  conta: "regularizacao",
  data_referencia: new Date().toISOString().slice(0, 10),
  seguidores_total: null,
  seguidores_ganhos: null,
  alcance: null,
  interacoes: null,
  posts_publicados: null,
  observacao: "",
};

export function InstagramDashboard({
  metrics,
  currentUserId,
}: {
  metrics: InstagramMetric[];
  currentUserId: string;
}) {
  const supabase = createClient();
  const [linhas, setLinhas] = useState<InstagramMetric[]>(metrics);
  const [form, setForm] = useState<NewInstagramMetric>(campoVazio);
  const [salvando, setSalvando] = useState(false);
  const [erro, setErro] = useState("");

  const porConta = useMemo(() => {
    const mapa = new Map<InstagramConta, InstagramMetric[]>();
    for (const c of CONTAS) mapa.set(c.id, []);
    for (const l of linhas) {
      // mais recente primeiro, ja que listInstagramMetrics ordena por data_referencia desc
      mapa.get(l.conta)?.push(l);
    }
    return mapa;
  }, [linhas]);

  const grafico = useMemo(() => {
    const datas = Array.from(new Set(linhas.map((l) => l.data_referencia))).sort();
    return datas.map((data) => {
      const ponto: Record<string, string | number | null> = { data: dataBR(data) };
      for (const c of CONTAS) {
        const achou = linhas.find((l) => l.conta === c.id && l.data_referencia === data);
        ponto[c.id] = achou?.seguidores_total ?? null;
      }
      return ponto;
    });
  }, [linhas]);

  async function salvar(e: React.FormEvent) {
    e.preventDefault();
    setSalvando(true);
    setErro("");
    try {
      const salvo = await upsertInstagramMetric(supabase, form, currentUserId);
      setLinhas((prev) => [salvo, ...prev.filter((l) => l.id !== salvo.id)]);
      setForm({ ...campoVazio, conta: form.conta });
    } catch (err) {
      setErro(err instanceof Error ? err.message : "Não foi possível salvar.");
    } finally {
      setSalvando(false);
    }
  }

  async function excluir(id: string) {
    if (!confirm("Excluir este registro?")) return;
    setLinhas((prev) => prev.filter((l) => l.id !== id));
    try {
      await deleteInstagramMetric(supabase, id);
    } catch {
      setErro("Não foi possível excluir — recarregue a página.");
    }
  }

  return (
    <div className="space-y-4">
      <DashHeader name="Instagram" />

      <div className="grid gap-4 sm:grid-cols-2">
        {CONTAS.map((c) => {
          const [atual, anterior] = porConta.get(c.id) ?? [];
          return (
            <StatCard
              key={c.id}
              label={c.nome}
              value={num(atual?.seguidores_total)}
              valueColor={c.cor}
              aside={
                <MiniStats
                  items={[
                    { label: "Alcance", value: num(atual?.alcance) },
                    { label: "Interações", value: num(atual?.interacoes) },
                    { label: "Posts", value: num(atual?.posts_publicados) },
                  ]}
                />
              }
              delta={
                atual && anterior ? (
                  <Delta
                    current={atual.seguidores_total ?? 0}
                    previous={anterior.seguidores_total ?? 0}
                    label={dataBR(anterior.data_referencia)}
                    format={(v) => v.toLocaleString("pt-BR")}
                    mode="abs"
                  />
                ) : undefined
              }
            >
              {atual ? `Atualizado em ${dataBR(atual.data_referencia)}` : "Nenhum lançamento ainda."}
            </StatCard>
          );
        })}
      </div>

      {grafico.length > 1 && (
        <Panel
          title="Seguidores ao longo do tempo"
          legend={CONTAS.map((c) => ({ color: c.cor, label: c.nome }))}
        >
          <ResponsiveContainer width="100%" height={240}>
            <LineChart data={grafico} margin={{ top: 16, right: 8, left: -16, bottom: 0 }}>
              <CartesianGrid stroke="#eee8d8" vertical={false} />
              <XAxis dataKey="data" tick={{ fontSize: 11, fill: C.gray }} axisLine={false} tickLine={false} />
              <YAxis tick={{ fontSize: 11, fill: C.gray }} axisLine={false} tickLine={false} width={48} />
              <Tooltip />
              {CONTAS.map((c) => (
                <Line
                  key={c.id}
                  type="monotone"
                  dataKey={c.id}
                  name={c.nome}
                  stroke={c.cor}
                  strokeWidth={2}
                  dot={{ r: 3 }}
                  connectNulls
                />
              ))}
            </LineChart>
          </ResponsiveContainer>
        </Panel>
      )}

      <Panel title="Lançar / atualizar métricas da semana">
        <form onSubmit={salvar} className="grid gap-3 pt-2 sm:grid-cols-3 lg:grid-cols-6">
          <label className="text-xs text-neutral-500 sm:col-span-1">
            Conta
            <select
              className="mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
              value={form.conta}
              onChange={(e) => setForm((f) => ({ ...f, conta: e.target.value as InstagramConta }))}
            >
              {CONTAS.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nome}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs text-neutral-500">
            Data
            <input
              type="date"
              required
              className="mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
              value={form.data_referencia}
              onChange={(e) => setForm((f) => ({ ...f, data_referencia: e.target.value }))}
            />
          </label>
          {(
            [
              ["seguidores_total", "Seguidores"],
              ["seguidores_ganhos", "Ganhos no período"],
              ["alcance", "Alcance"],
              ["interacoes", "Interações"],
              ["posts_publicados", "Posts no período"],
            ] as const
          ).map(([campo, rotulo]) => (
            <label key={campo} className="text-xs text-neutral-500">
              {rotulo}
              <input
                type="number"
                min={0}
                className="mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
                value={form[campo] ?? ""}
                onChange={(e) =>
                  setForm((f) => ({ ...f, [campo]: e.target.value === "" ? null : Number(e.target.value) }))
                }
              />
            </label>
          ))}
          <label className="text-xs text-neutral-500 sm:col-span-3 lg:col-span-6">
            Observação (opcional — ex.: qual post teve melhor desempenho)
            <input
              type="text"
              className="mt-1 w-full rounded-md border px-2 py-1.5 text-sm"
              value={form.observacao ?? ""}
              onChange={(e) => setForm((f) => ({ ...f, observacao: e.target.value }))}
            />
          </label>
          <div className="flex items-end sm:col-span-3 lg:col-span-6">
            <button
              type="submit"
              disabled={salvando}
              className="rounded-md px-4 py-1.5 text-sm font-medium text-white disabled:opacity-50"
              style={{ background: C.ink }}
            >
              {salvando ? "Salvando..." : "Salvar lançamento"}
            </button>
            {erro && <span className="ml-3 self-center text-xs text-red-600">{erro}</span>}
          </div>
        </form>
      </Panel>

      <Panel title="Histórico">
        <div className="max-h-96 overflow-auto pt-2">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-left text-neutral-500">
                <th className="py-1 pr-3">Data</th>
                <th className="py-1 pr-3">Conta</th>
                <th className="py-1 pr-3 text-right">Seguidores</th>
                <th className="py-1 pr-3 text-right">Alcance</th>
                <th className="py-1 pr-3 text-right">Interações</th>
                <th className="py-1 pr-3 text-right">Posts</th>
                <th className="py-1 pr-3">Observação</th>
                <th className="w-6 py-1" />
              </tr>
            </thead>
            <tbody>
              {linhas.map((l) => {
                const conta = CONTAS.find((c) => c.id === l.conta);
                return (
                  <tr key={l.id} className="group border-t" style={{ borderColor: "#eee8d8" }}>
                    <td className="py-1.5 pr-3 whitespace-nowrap">{dataBR(l.data_referencia)}</td>
                    <td className="py-1.5 pr-3 whitespace-nowrap" style={{ color: conta?.cor }}>
                      {conta?.nome}
                    </td>
                    <td className="py-1.5 pr-3 text-right">{num(l.seguidores_total)}</td>
                    <td className="py-1.5 pr-3 text-right">{num(l.alcance)}</td>
                    <td className="py-1.5 pr-3 text-right">{num(l.interacoes)}</td>
                    <td className="py-1.5 pr-3 text-right">{num(l.posts_publicados)}</td>
                    <td className="py-1.5 pr-3 text-neutral-500">{l.observacao}</td>
                    <td className="py-1.5 text-right">
                      <button
                        onClick={() => excluir(l.id)}
                        className="text-neutral-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
                        title="Excluir"
                      >
                        ×
                      </button>
                    </td>
                  </tr>
                );
              })}
              {linhas.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-8 text-center text-neutral-400">
                    Nenhum lançamento ainda.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
