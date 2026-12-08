"use client";

import { useMemo, useState } from "react";
import { ChevronRight, Plus, Trash2 } from "lucide-react";
import clsx from "clsx";
import { createClient } from "@/lib/supabase/client";
import {
  copyBudgetYear,
  deleteBudgetAccount,
  deleteBudgetAccountAll,
  deleteBudgetYear,
  upsertBudgetEntry,
} from "@/lib/data/budget";
import type { BudgetEntry, Shop9Conta } from "@/lib/supabase/types";
import { brl2, C, DashHeader, MONTHS, Panel } from "@/components/dashboards/theme";

type Linha = { subItem: string | null; valores: number[] }; // valores[0..11] = jan..dez
type Conta = { planoCodigo: number | null; planoNome: string; linhas: Linha[] };

function emptyMonths(): number[] {
  return Array(12).fill(0);
}

function agruparPorConta(entries: BudgetEntry[], ano: number): Conta[] {
  const porConta = new Map<string, Conta>();
  for (const e of entries) {
    if (e.ano !== ano) continue;
    const chave = `${e.plano_codigo ?? "—"}|${e.plano_nome}`;
    let conta = porConta.get(chave);
    if (!conta) {
      conta = { planoCodigo: e.plano_codigo, planoNome: e.plano_nome, linhas: [] };
      porConta.set(chave, conta);
    }
    let linha = conta.linhas.find((l) => l.subItem === e.sub_item);
    if (!linha) {
      linha = { subItem: e.sub_item, valores: emptyMonths() };
      conta.linhas.push(linha);
    }
    linha.valores[e.mes - 1] = e.valor;
  }
  return Array.from(porConta.values()).sort((a, b) => a.planoNome.localeCompare(b.planoNome));
}

function execPorMes(contas: Shop9Conta[], planoCodigo: number | null, ano: number): number[] {
  const out = emptyMonths();
  if (planoCodigo == null) return out;
  for (const c of contas) {
    if (c.pagar_receber !== "P" || c.plano_codigo !== planoCodigo) continue;
    if (!c.data_quitacao || c.valor_quitado <= 0) continue;
    const [y, m] = c.data_quitacao.split("-");
    if (Number(y) !== ano) continue;
    out[Number(m) - 1] += c.valor_quitado;
  }
  return out;
}

const soma = (v: number[]) => v.reduce((s, n) => s + n, 0);

export function PlanejamentoDashboard({
  entries: initialEntries,
  contas,
  currentUserId,
}: {
  entries: BudgetEntry[];
  contas: Shop9Conta[];
  currentUserId: string;
}) {
  const supabase = createClient();
  const [entries, setEntries] = useState<BudgetEntry[]>(initialEntries);
  const [expandido, setExpandido] = useState<Set<string>>(new Set());
  const [erro, setErro] = useState("");

  const [anoCriado, setAnoCriado] = useState<number[]>([]); // anos em branco criados nesta sessão (sem lançamento ainda)
  const anos = useMemo(() => {
    const anosUnicos = Array.from(new Set([...entries.map((e) => e.ano), ...anoCriado]));
    const atual = new Date().getFullYear();
    if (anosUnicos.length === 0) anosUnicos.push(atual);
    if (!anosUnicos.includes(atual)) anosUnicos.push(atual);
    return anosUnicos.sort((a, b) => a - b);
  }, [entries, anoCriado]);

  const [ano, setAno] = useState(() => anos[anos.length - 1]);
  const contasAno = useMemo(() => agruparPorConta(entries, ano), [entries, ano]);
  const anoAnteriorDisponivel = useMemo(() => {
    const anteriores = anos.filter((a) => a !== ano && a < ano);
    return anteriores.length > 0 ? Math.max(...anteriores) : null;
  }, [anos, ano]);

  function chaveConta(c: { planoCodigo: number | null; planoNome: string }) {
    return `${c.planoCodigo ?? "—"}|${c.planoNome}`;
  }

  function toggle(chave: string) {
    setExpandido((prev) => {
      const next = new Set(prev);
      if (next.has(chave)) next.delete(chave);
      else next.add(chave);
      return next;
    });
  }

  async function salvarCelula(
    conta: Conta,
    subItem: string | null,
    mes: number, // 1..12
    valor: number
  ) {
    setErro("");
    const key = `${ano}|${conta.planoNome}|${subItem ?? ""}`;
    try {
      const salvo = await upsertBudgetEntry(
        supabase,
        { ano, plano_codigo: conta.planoCodigo, plano_nome: conta.planoNome, sub_item: subItem, mes, valor },
        currentUserId
      );
      setEntries((prev) => [
        ...prev.filter((e) => !(e.ano === ano && e.plano_nome === conta.planoNome && e.sub_item === subItem && e.mes === mes)),
        salvo,
      ]);
    } catch {
      setErro(`Não foi possível salvar "${conta.planoNome}" (${key}) — tente de novo.`);
    }
  }

  async function novaConta() {
    const nome = prompt("Nome da conta (ex.: 62 - Nova despesa):");
    if (!nome?.trim()) return;
    const codigoStr = prompt("Código numérico da conta no Shop9 (opcional, deixe vazio se não existir):");
    const codigo = codigoStr?.trim() ? Number(codigoStr.trim()) : null;
    await salvarCelula({ planoCodigo: Number.isNaN(codigo) ? null : codigo, planoNome: nome.trim(), linhas: [] }, null, 1, 0);
  }

  async function novaLinha(conta: Conta) {
    const nome = prompt(`Nome da subdivisão de "${conta.planoNome}" (ex.: PLACART):`);
    if (!nome?.trim()) return;
    await salvarCelula(conta, nome.trim(), 1, 0);
  }

  async function excluirConta(conta: Conta, subItem: string | null) {
    const label = subItem ? `${conta.planoNome} - ${subItem}` : conta.planoNome;
    if (!confirm(`Excluir "${label}" de ${ano}?`)) return;
    try {
      await deleteBudgetAccount(supabase, ano, conta.planoNome, subItem);
      setEntries((prev) => prev.filter((e) => !(e.ano === ano && e.plano_nome === conta.planoNome && e.sub_item === subItem)));
    } catch {
      setErro(`Não foi possível excluir "${label}".`);
    }
  }

  // Exclui a conta inteira (linha principal + todas as subdivisões) do ano atual.
  async function excluirContaInteira(conta: Conta) {
    if (!confirm(`Excluir a conta "${conta.planoNome}" inteira (com todas as subdivisões) de ${ano}?`)) return;
    try {
      await deleteBudgetAccountAll(supabase, ano, conta.planoNome);
      setEntries((prev) => prev.filter((e) => !(e.ano === ano && e.plano_nome === conta.planoNome)));
    } catch {
      setErro(`Não foi possível excluir a conta "${conta.planoNome}".`);
    }
  }

  async function copiarPara(anoOrigem: number, anoDestino: number, comValores: boolean) {
    setErro("");
    try {
      await copyBudgetYear(supabase, anoOrigem, anoDestino, currentUserId, comValores);
      const copiadas = entries
        .filter((e) => e.ano === anoOrigem)
        .map((e) => ({ ...e, id: `${e.id}-${anoDestino}`, ano: anoDestino, valor: comValores ? e.valor : 0 }));
      setAnoCriado((prev) => (prev.includes(anoDestino) ? prev : [...prev, anoDestino]));
      setEntries((prev) => [...prev, ...copiadas]);
    } catch (err) {
      setErro(err instanceof Error ? err.message : `Não foi possível copiar ${anoOrigem}.`);
    }
  }

  // Novo ano: pergunta se deve trazer as mesmas contas do ano mais recente e,
  // se sim, se deve trazer também os valores ou só a estrutura (zerada).
  function novoAno() {
    const anoStr = prompt("Novo ano de planejamento (ex.: 2027):");
    if (!anoStr?.trim()) return;
    const novo = Number(anoStr.trim());
    if (!Number.isInteger(novo)) return;
    setAnoCriado((prev) => (prev.includes(novo) ? prev : [...prev, novo]));
    setAno(novo);

    const anoReferencia = anos.filter((a) => a !== novo).sort((a, b) => b - a)[0];
    if (anoReferencia == null) return;
    if (!confirm(`Trazer as mesmas contas de ${anoReferencia} para ${novo}?`)) return;
    const comValores = confirm(
      `Trazer também os valores de ${anoReferencia}? OK = com valores. Cancelar = só as contas, zeradas.`
    );
    copiarPara(anoReferencia, novo, comValores);
  }

  async function excluirAno(a: number) {
    if (!confirm(`Excluir todo o planejamento de ${a}? Essa ação não pode ser desfeita.`)) return;
    setErro("");
    try {
      await deleteBudgetYear(supabase, a);
      setEntries((prev) => prev.filter((e) => e.ano !== a));
      setAnoCriado((prev) => prev.filter((x) => x !== a));
      if (ano === a) {
        const restantes = anos.filter((x) => x !== a);
        setAno(restantes[restantes.length - 1] ?? new Date().getFullYear());
      }
    } catch {
      setErro(`Não foi possível excluir o ano ${a}.`);
    }
  }

  const totalPlanejadoAno = contasAno.reduce((s, c) => s + c.linhas.reduce((s2, l) => s2 + soma(l.valores), 0), 0);
  const totalExecutadoAno = contasAno.reduce((s, c) => s + soma(execPorMes(contas, c.planoCodigo, ano)), 0);

  return (
    <div className="space-y-4">
      <DashHeader name="Planejamento">
        {anos.map((a) => (
          <span key={a} className="group relative inline-flex items-center">
            <button
              onClick={() => setAno(a)}
              className="rounded-full px-4 py-1 text-sm font-medium transition"
              style={{ background: ano === a ? C.brown : C.tan, color: ano === a ? "#fff" : C.ink }}
            >
              {a}
            </button>
            <button
              onClick={(e) => {
                e.stopPropagation();
                excluirAno(a);
              }}
              className="absolute -right-1 -top-1 hidden h-4 w-4 items-center justify-center rounded-full bg-red-500 text-white group-hover:flex"
              title={`Excluir planejamento de ${a}`}
            >
              <Trash2 size={9} />
            </button>
          </span>
        ))}
        <button
          onClick={novoAno}
          className="flex items-center gap-1 rounded-full px-3 py-1 text-sm font-medium"
          style={{ background: C.tan, color: C.ink }}
          title="Planejar um novo ano"
        >
          <Plus size={14} /> Novo ano
        </button>
      </DashHeader>

      {erro && <p className="text-xs text-red-600">{erro}</p>}

      <Panel title={`Provisionado vs executado · ${ano}`}>
        <div className="flex items-center justify-between pt-2 pb-1 text-xs text-neutral-500">
          <span>Clique numa conta para abrir os 12 meses e editar.</span>
          <button onClick={novaConta} className="flex items-center gap-1 font-medium" style={{ color: C.brown }}>
            <Plus size={13} /> Nova conta
          </button>
        </div>
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="border-b text-left text-neutral-500" style={{ borderColor: "#eee8d8" }}>
                <th className="py-2 pr-3">Conta</th>
                <th className="py-2 pr-3 text-right">Planejado ({ano})</th>
                <th className="py-2 pr-3 text-right">Executado ({ano})</th>
                <th className="py-2 pr-3 text-right">Diferença</th>
                <th className="w-6" />
              </tr>
            </thead>
            <tbody>
              {contasAno.map((conta) => {
                const chave = chaveConta(conta);
                const planejadoMes = emptyMonths();
                for (const l of conta.linhas) l.valores.forEach((v, i) => (planejadoMes[i] += v));
                const executadoMes = execPorMes(contas, conta.planoCodigo, ano);
                const totalPlan = soma(planejadoMes);
                const totalExec = soma(executadoMes);
                const diff = totalExec - totalPlan;
                const aberto = expandido.has(chave);

                return (
                  <ContaRow
                    key={chave}
                    conta={conta}
                    aberto={aberto}
                    onToggle={() => toggle(chave)}
                    planejadoMes={planejadoMes}
                    executadoMes={executadoMes}
                    totalPlan={totalPlan}
                    totalExec={totalExec}
                    diff={diff}
                    onSalvarCelula={salvarCelula}
                    onNovaLinha={() => novaLinha(conta)}
                    onExcluir={excluirConta}
                    onExcluirConta={() => excluirContaInteira(conta)}
                  />
                );
              })}
              {contasAno.length === 0 && (
                <tr>
                  <td colSpan={5} className="py-10 text-center text-neutral-400">
                    <p>Nenhuma conta planejada em {ano} ainda.</p>
                    {anoAnteriorDisponivel != null && (
                      <div className="mt-2 flex flex-col items-center gap-1 text-xs font-medium">
                        <button
                          onClick={() => copiarPara(anoAnteriorDisponivel, ano, true)}
                          className="underline"
                          style={{ color: C.brown }}
                        >
                          Trazer as contas e os valores de {anoAnteriorDisponivel}
                        </button>
                        <button
                          onClick={() => copiarPara(anoAnteriorDisponivel, ano, false)}
                          className="underline"
                          style={{ color: C.brown }}
                        >
                          Trazer só as contas de {anoAnteriorDisponivel} (zeradas)
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              )}
            </tbody>
            {contasAno.length > 0 && (
              <tfoot>
                <tr className="border-t font-semibold" style={{ borderColor: "#eee8d8" }}>
                  <td className="py-2 pr-3">Total</td>
                  <td className="py-2 pr-3 text-right">{brl2.format(totalPlanejadoAno)}</td>
                  <td className="py-2 pr-3 text-right">{brl2.format(totalExecutadoAno)}</td>
                  <td
                    className="py-2 pr-3 text-right"
                    style={{ color: totalExecutadoAno > totalPlanejadoAno ? C.red : C.green }}
                  >
                    {brl2.format(totalExecutadoAno - totalPlanejadoAno)}
                  </td>
                  <td />
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </Panel>
    </div>
  );
}

function ContaRow({
  conta,
  aberto,
  onToggle,
  planejadoMes,
  executadoMes,
  totalPlan,
  totalExec,
  diff,
  onSalvarCelula,
  onNovaLinha,
  onExcluir,
  onExcluirConta,
}: {
  conta: Conta;
  aberto: boolean;
  onToggle: () => void;
  planejadoMes: number[];
  executadoMes: number[];
  totalPlan: number;
  totalExec: number;
  diff: number;
  onSalvarCelula: (conta: Conta, subItem: string | null, mes: number, valor: number) => Promise<void>;
  onNovaLinha: () => void;
  onExcluir: (conta: Conta, subItem: string | null) => void;
  onExcluirConta: () => void;
}) {
  return (
    <>
      <tr className="group cursor-pointer border-b hover:bg-neutral-50" style={{ borderColor: "#eee8d8" }} onClick={onToggle}>
        <td className="py-2 pr-3">
          <span className="flex items-center gap-1.5">
            <ChevronRight size={13} className={clsx("transition text-neutral-400", aberto && "rotate-90")} />
            {conta.planoNome}
            {conta.planoCodigo == null && (
              <span className="rounded-full bg-amber-100 px-1.5 py-0.5 text-[10px] font-medium text-amber-800">
                sem código Shop9
              </span>
            )}
          </span>
        </td>
        <td className="py-2 pr-3 text-right">{brl2.format(totalPlan)}</td>
        <td className="py-2 pr-3 text-right">{conta.planoCodigo == null ? "—" : brl2.format(totalExec)}</td>
        <td
          className="py-2 pr-3 text-right"
          style={{ color: conta.planoCodigo == null ? C.gray : diff > 0 ? C.red : C.green }}
        >
          {conta.planoCodigo == null ? "—" : brl2.format(diff)}
        </td>
        <td className="py-2 text-right">
          <button
            onClick={(e) => {
              e.stopPropagation();
              onExcluirConta();
            }}
            className="text-neutral-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
            title="Excluir conta inteira"
          >
            <Trash2 size={13} />
          </button>
        </td>
      </tr>
      {aberto && (
        <tr>
          <td colSpan={5} className="bg-neutral-50/60 px-3 py-3">
            <table className="w-full text-[11px]">
              <thead>
                <tr className="text-neutral-500">
                  <th className="py-1 pr-2 text-left">Linha</th>
                  {MONTHS.map((m) => (
                    <th key={m} className="px-1 py-1 text-right capitalize">
                      {m}
                    </th>
                  ))}
                  <th className="w-6" />
                </tr>
              </thead>
              <tbody>
                {conta.linhas.map((linha) => (
                  <tr key={linha.subItem ?? "__base__"} className="group">
                    <td className="py-1 pr-2 text-neutral-600">{linha.subItem ?? "Principal"}</td>
                    {linha.valores.map((v, i) => (
                      <td key={i} className="px-1 py-1">
                        <input
                          type="number"
                          defaultValue={v === 0 ? "" : v}
                          onBlur={(e) => onSalvarCelula(conta, linha.subItem, i + 1, Number(e.target.value) || 0)}
                          className="w-16 rounded border px-1 py-0.5 text-right outline-none focus:border-neutral-900"
                          style={{ borderColor: "#eee8d8" }}
                        />
                      </td>
                    ))}
                    <td className="py-1 text-right">
                      <button
                        onClick={() => onExcluir(conta, linha.subItem)}
                        className="text-neutral-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
                        title="Excluir linha"
                      >
                        <Trash2 size={12} />
                      </button>
                    </td>
                  </tr>
                ))}
                <tr className="font-medium text-neutral-700">
                  <td className="py-1 pr-2">Planejado</td>
                  {planejadoMes.map((v, i) => (
                    <td key={i} className="px-1 py-1 text-right">
                      {brl2.format(v)}
                    </td>
                  ))}
                  <td />
                </tr>
                {conta.planoCodigo != null && (
                  <>
                    <tr className="text-neutral-500">
                      <td className="py-1 pr-2">Executado</td>
                      {executadoMes.map((v, i) => (
                        <td key={i} className="px-1 py-1 text-right">
                          {brl2.format(v)}
                        </td>
                      ))}
                      <td />
                    </tr>
                    <tr>
                      <td className="py-1 pr-2">Diferença</td>
                      {executadoMes.map((v, i) => {
                        const d = v - planejadoMes[i];
                        return (
                          <td key={i} className="px-1 py-1 text-right" style={{ color: d > 0 ? C.red : C.green }}>
                            {brl2.format(d)}
                          </td>
                        );
                      })}
                      <td />
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            <button onClick={onNovaLinha} className="mt-2 flex items-center gap-1 text-xs font-medium" style={{ color: C.brown }}>
              <Plus size={12} /> Nova subdivisão
            </button>
          </td>
        </tr>
      )}
    </>
  );
}
