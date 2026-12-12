import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { Experiment, HistoryPoint } from "../types";
import { formatClock, formatNumber } from "../lib/format";

const AXIS = { stroke: "#334155", tick: { fill: "#64748b", fontSize: 11 }, tickLine: false, axisLine: false } as const;
const GRID = { stroke: "rgba(148,163,184,0.08)", vertical: false } as const;

interface TooltipPayloadItem {
  name?: string;
  value?: number | string;
  color?: string;
  dataKey?: string;
}

export function ChartTooltip({
  active,
  payload,
  label,
  labelFormatter,
  unit = "",
}: {
  active?: boolean;
  payload?: TooltipPayloadItem[];
  label?: string | number;
  labelFormatter?: (label: string | number) => string;
  unit?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  return (
    <div className="rounded-xl border border-white/10 bg-night-900/95 px-3 py-2 text-xs shadow-xl backdrop-blur">
      <p className="mb-1.5 text-[10px] uppercase tracking-wider text-slate-500">
        {labelFormatter ? labelFormatter(label ?? "") : label}
      </p>
      {payload.map((item, index) => (
        <div key={index} className="flex items-center justify-between gap-4 py-0.5">
          <span className="flex items-center gap-1.5 text-slate-400">
            <span className="h-1.5 w-1.5 rounded-full" style={{ background: item.color }} />
            {item.name}
          </span>
          <span className="font-medium text-slate-200">
            {typeof item.value === "number" ? formatNumber(item.value, 1) : item.value}
            {unit}
          </span>
        </div>
      ))}
    </div>
  );
}

function ChartEmpty({ message }: { message: string }) {
  return (
    <div className="flex h-full min-h-[180px] items-center justify-center rounded-xl border border-dashed border-white/10 bg-white/[0.01] text-center text-xs text-slate-600">
      {message}
    </div>
  );
}

export function DensityChart({ data, height = 230 }: { data: HistoryPoint[]; height?: number }) {
  if (data.length < 2) return <ChartEmpty message="Start the simulation to stream live vehicle density." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
        <defs>
          <linearGradient id="densityFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#22d3ee" stopOpacity={0.35} />
            <stop offset="100%" stopColor="#22d3ee" stopOpacity={0} />
          </linearGradient>
        </defs>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="t" {...AXIS} tickFormatter={(value) => formatClock(Number(value))} minTickGap={32} />
        <YAxis {...AXIS} width={44} />
        <Tooltip content={<ChartTooltip labelFormatter={(value) => `Simulation ${formatClock(Number(value))}`} />} />
        <Area type="monotone" dataKey="vehicles" name="Vehicles" stroke="#22d3ee" strokeWidth={2} fill="url(#densityFill)" isAnimationActive={false} />
      </AreaChart>
    </ResponsiveContainer>
  );
}

export function WaitingChart({ data, height = 220 }: { data: HistoryPoint[]; height?: number }) {
  if (data.length < 2) return <ChartEmpty message="Waiting time appears after the first simulated seconds." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="t" {...AXIS} tickFormatter={(value) => formatClock(Number(value))} minTickGap={32} />
        <YAxis {...AXIS} width={44} />
        <Tooltip content={<ChartTooltip labelFormatter={(value) => `Simulation ${formatClock(Number(value))}`} unit=" s" />} />
        <Line type="monotone" dataKey="waiting" name="Avg waiting" stroke="#fbbf24" strokeWidth={2} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="queue" name="Avg queue" stroke="#fb7185" strokeWidth={1.5} dot={false} strokeDasharray="4 4" isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function throughputSeries(data: HistoryPoint[]) {
  if (data.length === 0) return [];
  const start = data[0];
  const points: { t: number; rate: number }[] = [];
  let windowStart = data[0];
  for (const point of data) {
    if (point.t - windowStart.t >= 20) {
      const delta = point.throughput - windowStart.throughput;
      const seconds = Math.max(1, point.t - windowStart.t);
      points.push({ t: point.t, rate: Math.round((delta / seconds) * 60) });
      windowStart = point;
    }
  }
  if (points.length === 0 && data[data.length - 1] !== start) {
    const last = data[data.length - 1];
    const seconds = Math.max(1, last.t - start.t);
    points.push({ t: last.t, rate: Math.round(((last.throughput - start.throughput) / seconds) * 60) });
  }
  return points;
}

export function ThroughputChart({ data, height = 220 }: { data: HistoryPoint[]; height?: number }) {
  const series = throughputSeries(data);
  if (series.length < 1) return <ChartEmpty message="Throughput needs at least 20 seconds of simulation." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={series} margin={{ top: 8, right: 6, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="t" {...AXIS} tickFormatter={(value) => formatClock(Number(value))} minTickGap={24} />
        <YAxis {...AXIS} width={44} />
        <Tooltip content={<ChartTooltip labelFormatter={(value) => `Simulation ${formatClock(Number(value))}`} unit=" veh/min" />} />
        <Bar dataKey="rate" name="Throughput" fill="#34d399" radius={[4, 4, 0, 0]} maxBarSize={18} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function QueueBars({ queues, height = 200 }: { queues: Record<string, number>; height?: number }) {
  const data = ["north", "south", "east", "west"].map((direction) => ({
    direction: direction.toUpperCase(),
    queue: queues[direction] ?? 0,
  }));
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} layout="vertical" margin={{ top: 4, right: 18, left: -8, bottom: 0 }}>
        <CartesianGrid stroke="rgba(148,163,184,0.08)" horizontal={false} />
        <XAxis type="number" {...AXIS} allowDecimals={false} />
        <YAxis type="category" dataKey="direction" {...AXIS} width={54} />
        <Tooltip content={<ChartTooltip unit=" veh" />} />
        <Bar dataKey="queue" name="Queue" radius={[0, 5, 5, 0]} maxBarSize={18}>
          {data.map((entry) => (
            <Cell
              key={entry.direction}
              fill={entry.queue >= 12 ? "#fb7185" : entry.queue >= 6 ? "#fbbf24" : "#22d3ee"}
            />
          ))}
        </Bar>
      </BarChart>
    </ResponsiveContainer>
  );
}

export function RewardCurve({
  data,
  height = 280,
}: {
  data: { episode: number; reward: number; avg_reward: number }[];
  height?: number;
}) {
  if (data.length === 0) return <ChartEmpty message="Start training to plot reward convergence." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <LineChart data={data} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="episode" {...AXIS} allowDecimals={false} />
        <YAxis {...AXIS} width={48} />
        <Tooltip content={<ChartTooltip labelFormatter={(value) => `Episode ${value}`} />} />
        <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
        <Line type="monotone" dataKey="reward" name="Episode reward" stroke="#22d3ee" strokeWidth={1.6} dot={false} isAnimationActive={false} />
        <Line type="monotone" dataKey="avg_reward" name="Moving average" stroke="#a78bfa" strokeWidth={2} dot={false} isAnimationActive={false} />
      </LineChart>
    </ResponsiveContainer>
  );
}

export function ComparisonChart({
  data,
  height = 300,
}: {
  data: { metric: string; fixed: number | null; rl: number | null }[];
  height?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="metric" {...AXIS} tick={{ fill: "#64748b", fontSize: 11 }} />
        <YAxis {...AXIS} width={48} />
        <Tooltip content={<ChartTooltip />} />
        <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
        <Bar dataKey="fixed" name="Fixed-time" fill="#64748b" radius={[4, 4, 0, 0]} maxBarSize={26} />
        <Bar dataKey="rl" name="DQN adaptive" fill="#22d3ee" radius={[4, 4, 0, 0]} maxBarSize={26} />
      </BarChart>
    </ResponsiveContainer>
  );
}

export function ExperimentTrendChart({ experiments, height = 260 }: { experiments: Experiment[]; height?: number }) {
  const data = experiments
    .filter((experiment) => experiment.status === "completed")
    .slice()
    .reverse()
    .map((experiment) => ({
      id: `#${experiment.id}`,
      waiting: experiment.avg_waiting_time,
      queue: experiment.avg_queue_length,
      mode: experiment.control_mode,
    }));
  if (data.length === 0) return <ChartEmpty message="Completed experiments will appear here." />;
  return (
    <ResponsiveContainer width="100%" height={height}>
      <BarChart data={data} margin={{ top: 8, right: 8, left: -12, bottom: 0 }}>
        <CartesianGrid {...GRID} />
        <XAxis dataKey="id" {...AXIS} />
        <YAxis {...AXIS} width={44} />
        <Tooltip content={<ChartTooltip />} />
        <Legend wrapperStyle={{ fontSize: 11, color: "#94a3b8" }} />
        <Bar dataKey="waiting" name="Avg waiting (s)" fill="#fbbf24" radius={[4, 4, 0, 0]} maxBarSize={24} />
        <Bar dataKey="queue" name="Avg queue (veh)" fill="#fb7185" radius={[4, 4, 0, 0]} maxBarSize={24} />
      </BarChart>
    </ResponsiveContainer>
  );
}
