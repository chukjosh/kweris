"use client";

import { useMemo } from "react";
import {
  LineChart,
  Line,
  BarChart,
  Bar,
  AreaChart,
  Area,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from "recharts";

interface ChartSpec {
  chartType: "line" | "bar" | "area";
  data: Record<string, string | number>[];
}

const COLORS = ["#171717", "#737373", "#a3a3a3", "#d4d4d4"];

export function ChartArtifact({ content }: { content: string }) {
  const spec = useMemo<ChartSpec | null>(() => {
    try {
      const parsed = JSON.parse(content);
      if (!parsed.data || !Array.isArray(parsed.data)) return null;
      return parsed;
    } catch {
      return null;
    }
  }, [content]);

  if (!spec) {
    return (
      <div className="p-4 text-sm text-red-500">
        Couldn&apos;t parse this chart. Expected JSON like{" "}
        <code>{`{ "chartType": "line", "data": [...] }`}</code>.
      </div>
    );
  }

  const seriesKeys = Object.keys(spec.data[0] || {}).filter((k) => k !== "name");
  const ChartComponent = spec.chartType === "bar" ? BarChart : spec.chartType === "area" ? AreaChart : LineChart;

  return (
    <div className="p-4 h-full w-full">
      <ResponsiveContainer width="100%" height="100%">
        <ChartComponent data={spec.data}>
          <CartesianGrid strokeDasharray="3 3" className="stroke-neutral-200 dark:stroke-neutral-700" />
          <XAxis dataKey="name" fontSize={12} />
          <YAxis fontSize={12} />
          <Tooltip />
          {seriesKeys.length > 1 && <Legend />}
          {seriesKeys.map((key, i) =>
            spec.chartType === "bar" ? (
              <Bar key={key} dataKey={key} fill={COLORS[i % COLORS.length]} />
            ) : spec.chartType === "area" ? (
              <Area key={key} dataKey={key} stroke={COLORS[i % COLORS.length]} fill={COLORS[i % COLORS.length]} fillOpacity={0.2} />
            ) : (
              <Line key={key} dataKey={key} stroke={COLORS[i % COLORS.length]} strokeWidth={2} dot={false} />
            )
          )}
        </ChartComponent>
      </ResponsiveContainer>
    </div>
  );
}
