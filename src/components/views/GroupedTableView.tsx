"use client";

import { useState } from "react";
import Link from "next/link";
import { ChevronRight, ArrowUpRight, Trash2, Plus } from "lucide-react";
import clsx from "clsx";
import type { Client } from "@/lib/supabase/types";
import { buildTaskTree, type TaskWithAssignee } from "@/lib/data/tasks";
import { TableRow } from "@/components/views/TableView";

export type ClientGroup = {
  key: string;
  client: Client;
  osNumber: number | null;
  tasks: TaskWithAssignee[];
};

export function GroupedTableView({
  groups,
  onOpenTask,
  onDeleteTask,
  onDeleteGroup,
  onAddTaskToGroup,
  /** Na pagina do cliente o nome dele ja esta no cabecalho: so a O.S basta. */
  mostrarCliente = true,
  /**
   * Com busca/filtro ativo, a pessoa quer ver na hora o que encontrou, não
   * um cabeçalho pra clicar — abre todo grupo que sobrou do filtro. Sem
   * isso, uma busca por "441" que acha 1 grupo mostra só a linha de
   * cabeçalho (9 etapas escondidas) e parece que os dados sumiram.
   */
  forcarExpandido = false,
}: {
  groups: ClientGroup[];
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onDeleteGroup: (client: Client, osNumber: number | null, tasks: TaskWithAssignee[]) => void;
  onAddTaskToGroup: (client: Client, osNumber: number | null) => void;
  mostrarCliente?: boolean;
  forcarExpandido?: boolean;
}) {
  return (
    <div className="overflow-x-auto px-6 py-4">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="border-b border-neutral-200 text-left text-xs font-medium uppercase tracking-wide text-neutral-500">
            <th className="py-2 pr-4">{mostrarCliente ? "Cliente / Etapa" : "O.S / Etapa"}</th>
            <th className="py-2 pr-4">Serviço</th>
            <th className="py-2 pr-4">O.S</th>
            <th className="py-2 pr-4">Status</th>
            <th className="py-2 pr-4">Responsável</th>
            <th className="py-2 pr-4">Data limite</th>
            <th className="w-8 py-2" />
          </tr>
        </thead>
        <tbody>
          {groups.map((group) => (
            <ClientGroupRow
              key={group.key}
              group={group}
              onOpenTask={onOpenTask}
              onDeleteTask={onDeleteTask}
              onDeleteGroup={onDeleteGroup}
              onAddTaskToGroup={onAddTaskToGroup}
              mostrarCliente={mostrarCliente}
              forcarExpandido={forcarExpandido}
            />
          ))}
          {groups.length === 0 && (
            <tr>
              <td colSpan={7} className="py-8 text-center text-neutral-400">
                Nenhum cliente encontrado.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  );
}

function ClientGroupRow({
  group,
  onOpenTask,
  onDeleteTask,
  onDeleteGroup,
  onAddTaskToGroup,
  mostrarCliente = true,
  forcarExpandido = false,
}: {
  group: ClientGroup;
  onOpenTask: (taskId: string) => void;
  onDeleteTask: (taskId: string) => void;
  onDeleteGroup: (client: Client, osNumber: number | null, tasks: TaskWithAssignee[]) => void;
  onAddTaskToGroup: (client: Client, osNumber: number | null) => void;
  mostrarCliente?: boolean;
  forcarExpandido?: boolean;
}) {
  const { client, osNumber, tasks } = group;
  const concluido = tasks.length > 0 && tasks.every((t) => t.status === "done");
  // O.S encerrada comeca fechada; a que ainda tem etapa pendente abre sozinha;
  // com busca/filtro ativo (forcarExpandido), todo grupo que sobrou abre.
  const [expanded, setExpanded] = useState(forcarExpandido || (!mostrarCliente && !concluido));
  const tree = buildTaskTree(tasks);

  const total = tasks.length;
  const done = tasks.filter((t) => t.status === "done").length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  return (
    <>
      <tr className="group border-b border-neutral-200 bg-neutral-50/80">
        <td className="py-2 pr-4" colSpan={6}>
          <div className="flex items-center gap-1.5">
            <button onClick={() => setExpanded((v) => !v)} className="text-neutral-500">
              <ChevronRight size={15} className={clsx("transition", expanded && "rotate-90")} />
            </button>
            {mostrarCliente && <span className="font-semibold text-neutral-900">{client.name}</span>}
            {osNumber != null ? (
              <span
                className={clsx(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  mostrarCliente
                    ? "bg-neutral-200 text-neutral-600"
                    : "bg-neutral-900 text-white"
                )}
              >
                O.S {osNumber}
              </span>
            ) : (
              !mostrarCliente && (
                <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-medium text-amber-800">
                  sem O.S
                </span>
              )
            )}
            <span className="text-xs text-neutral-400">({tasks.length})</span>
            {total > 0 && (
              <span
                className={clsx(
                  "rounded-full px-2 py-0.5 text-xs font-medium",
                  pct === 100 ? "bg-green-100 text-green-700" : "bg-neutral-200 text-neutral-600"
                )}
                title={`${done} de ${total} etapas concluídas`}
              >
                {pct}%
              </span>
            )}
            {concluido && (
              <span className="rounded-full bg-green-100 px-2 py-0.5 text-xs font-medium text-green-700">
                encerrada
              </span>
            )}
            {mostrarCliente && (
            <Link
              href={`/clients/${client.id}`}
              className="ml-1 text-neutral-400 hover:text-neutral-700"
              title="Abrir página do cliente"
            >
              <ArrowUpRight size={14} />
            </Link>
            )}
          </div>
        </td>
        <td className="py-2 pr-2 text-right">
          <button
            onClick={() => {
              const label = osNumber != null ? `${client.name} (O.S ${osNumber})` : client.name;
              if (confirm(`Excluir "${label}" e todas as suas ${tasks.length} etapas?`)) {
                onDeleteGroup(client, osNumber, tasks);
              }
            }}
            className="text-neutral-300 opacity-0 hover:text-red-500 group-hover:opacity-100"
            title="Excluir"
          >
            <Trash2 size={14} />
          </button>
        </td>
      </tr>

      {expanded && (
        <>
          {tree.map((task) => (
            <TableRow key={task.id} task={task} depth={1} onOpenTask={onOpenTask} onDeleteTask={onDeleteTask} />
          ))}
          <tr>
            <td colSpan={7} className="py-1 pl-7">
              <button
                onClick={() => onAddTaskToGroup(client, osNumber)}
                className="flex items-center gap-1 py-1 text-xs text-neutral-400 hover:text-neutral-700"
              >
                <Plus size={12} /> Nova etapa
              </button>
            </td>
          </tr>
        </>
      )}
    </>
  );
}
