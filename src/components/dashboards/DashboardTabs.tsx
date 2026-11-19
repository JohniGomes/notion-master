"use client";

import { useState } from "react";
import type { InstagramMetric, Shop9Conta, Shop9Lookup, Shop9Os, Shop9OsItem } from "@/lib/supabase/types";
import type { PeopleTask } from "@/lib/data/shop9";
import { C } from "@/components/dashboards/theme";
import { FinanceiroDashboard } from "@/components/dashboards/FinanceiroDashboard";
import { ComercialDashboard } from "@/components/dashboards/ComercialDashboard";
import { PessoasDashboard } from "@/components/dashboards/PessoasDashboard";
import { InstagramDashboard } from "@/components/dashboards/InstagramDashboard";
import { AssistenteChat } from "@/components/dashboards/AssistenteChat";

const TABS = [
  { id: "financeiro", label: "Financeiro" },
  { id: "comercial", label: "Comercial" },
  { id: "pessoas", label: "Pessoas" },
  { id: "instagram", label: "Instagram" },
  { id: "assistente", label: "Assistente IA" },
] as const;

export function DashboardTabs({
  contas,
  commercial,
  tasks,
  instagramMetrics,
  currentUserId,
}: {
  contas: Shop9Conta[];
  commercial: { os: Shop9Os[]; itens: Shop9OsItem[]; situacoes: Shop9Lookup[]; tipos: Shop9Lookup[] };
  tasks: PeopleTask[];
  instagramMetrics: InstagramMetric[];
  currentUserId: string;
}) {
  const [tab, setTab] = useState<(typeof TABS)[number]["id"]>("financeiro");

  return (
    <div className="px-6 pb-10 pt-4">
      <div className="mb-4 flex gap-2">
        {TABS.map((t) => (
          <button
            key={t.id}
            onClick={() => setTab(t.id)}
            className="rounded-full px-5 py-1.5 text-sm font-medium transition"
            style={{
              background: tab === t.id ? C.brown : C.tan,
              color: tab === t.id ? "#fff" : C.ink,
            }}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "financeiro" && <FinanceiroDashboard contas={contas} />}
      {tab === "comercial" && <ComercialDashboard {...commercial} />}
      {tab === "pessoas" && <PessoasDashboard tasks={tasks} />}
      {tab === "instagram" && (
        <InstagramDashboard metrics={instagramMetrics} currentUserId={currentUserId} />
      )}
      {tab === "assistente" && <AssistenteChat />}
    </div>
  );
}
