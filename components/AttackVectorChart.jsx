"use client";

import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { ATTACK_TYPE_LABELS } from "@/lib/constants.js";

const COLORS = {
  NONE: "#10b981",
  LOOP_STORM: "#f59e0b",
  SCRAPER_ABUSE: "#f97316",
  PROMPT_INJECTION: "#e11d48",
  DATA_EXFILTRATION: "#be123c",
  UNAUTHORIZED_TOOL: "#8b5cf6",
  TAINT_ESCALATION: "#ef4444",
  INSPECTION_FAILURE: "#64748b",
};

export default function AttackVectorChart({ data = [] }) {
  const chartData = data.map((item) => ({
    ...item,
    label: ATTACK_TYPE_LABELS[item.attackType] || item.attackType,
  }));
  const total = chartData.reduce((sum, item) => sum + item.count, 0);

  return (
    <div className="flex flex-col items-center gap-5 sm:flex-row lg:flex-col xl:flex-row">
      <div className="relative h-[176px] w-[176px] shrink-0">
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={chartData}
              dataKey="count"
              nameKey="label"
              innerRadius={54}
              outerRadius={82}
              paddingAngle={3}
              stroke="none"
            >
              {chartData.map((entry) => (
                <Cell
                  key={entry.attackType}
                  fill={COLORS[entry.attackType] || "#6366f1"}
                />
              ))}
            </Pie>
            <Tooltip
              formatter={(value, name) => [`${value} events`, name]}
              contentStyle={{
                backgroundColor: "var(--surface)",
                border: "1px solid var(--line)",
                borderRadius: 12,
                fontSize: 12,
                color: "var(--ink)",
              }}
            />
          </PieChart>
        </ResponsiveContainer>
        <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
          <span className="text-2xl font-bold tabular-nums">{total}</span>
          <span
            className="text-[0.62rem] font-semibold uppercase tracking-[0.12em]"
            style={{ color: "var(--muted)" }}
          >
            events
          </span>
        </div>
      </div>

      <ul className="w-full flex-1 space-y-2">
        {chartData.map((item) => (
          <li key={item.attackType} className="flex items-center justify-between gap-3 text-xs">
            <span className="flex min-w-0 items-center gap-2">
              <span
                className="h-2.5 w-2.5 shrink-0 rounded-full"
                style={{ backgroundColor: COLORS[item.attackType] || "#6366f1" }}
              />
              <span className="truncate" style={{ color: "var(--ink-soft)" }}>
                {item.label}
              </span>
            </span>
            <span className="shrink-0 font-semibold tabular-nums">{item.count}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
