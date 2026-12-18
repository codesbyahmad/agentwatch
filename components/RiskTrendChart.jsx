"use client";

import {
  Area,
  AreaChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";

function formatDay(dateStr) {
  const date = new Date(`${dateStr}T00:00:00Z`);
  if (Number.isNaN(date.getTime())) return dateStr;
  return date.toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}

function TrendTooltip({ active, payload }) {
  if (!active || !payload || payload.length === 0) return null;
  const point = payload[0].payload;
  return (
    <div className="aw-card p-3 text-xs" style={{ boxShadow: "var(--shadow)" }}>
      <p className="font-semibold">{point.label}</p>
      <p className="mt-1" style={{ color: "var(--muted)" }}>
        Avg risk:{" "}
        <span className="font-semibold" style={{ color: "var(--ink)" }}>
          {point.avgRisk}/100
        </span>
      </p>
      <p style={{ color: "var(--muted)" }}>
        {point.events} inspected · {point.blocked} blocked
      </p>
    </div>
  );
}

export default function RiskTrendChart({ data = [] }) {
  const chartData = data.map((item) => ({
    ...item,
    label: formatDay(item.date),
  }));

  return (
    <div className="h-[260px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <AreaChart data={chartData} margin={{ top: 8, right: 8, left: -16, bottom: 0 }}>
          <defs>
            <linearGradient id="awRiskFill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="#6366f1" stopOpacity={0.38} />
              <stop offset="100%" stopColor="#6366f1" stopOpacity={0.03} />
            </linearGradient>
          </defs>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(148, 163, 184, 0.28)"
            vertical={false}
          />
          <XAxis
            dataKey="label"
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#8b95a7" }}
            interval="preserveStartEnd"
            minTickGap={22}
          />
          <YAxis
            domain={[0, 100]}
            ticks={[0, 25, 50, 75, 100]}
            tickLine={false}
            axisLine={false}
            tick={{ fontSize: 11, fill: "#8b95a7" }}
            width={44}
          />
          <Tooltip content={<TrendTooltip />} cursor={{ stroke: "rgba(148,163,184,0.4)" }} />
          <Area
            type="monotone"
            dataKey="avgRisk"
            name="Avg risk"
            stroke="#6366f1"
            strokeWidth={2.4}
            fill="url(#awRiskFill)"
            dot={false}
            activeDot={{ r: 4, strokeWidth: 2, stroke: "#ffffff" }}
          />
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
}
