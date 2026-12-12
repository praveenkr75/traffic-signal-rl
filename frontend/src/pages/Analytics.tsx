import { useEffect, useState } from "react";
import { ArrowDownRight, ArrowUpRight, FileJson, FileSpreadsheet, Info, RefreshCw, Scale } from "lucide-react";
import { PageHeader } from "../components/Layout";
import { ComparisonChart, ExperimentTrendChart } from "../components/charts";
import { Badge, Button, EmptyState, Panel, StatCard } from "../components/ui";
import { api, reportUrl } from "../lib/api";
import { formatDateTime, formatNumber, titleCase } from "../lib/format";
import type { AnalyticsSummary } from "../types";

const METRICS = [
  { key: "avg_waiting_time", label: "Waiting time", unit: "s", lower: true },
  { key: "avg_queue_length", label: "Queue length", unit: "veh", lower: true },
  { key: "avg_travel_time", label: "Travel time", unit: "s", lower: true },
  { key: "throughput", label: "Throughput", unit: "veh", lower: false },
  { key: "co2_emissions", label: "CO₂ emissions", unit: "g", lower: true },
  { key: "avg_speed", label: "Average speed", unit: "m/s", lower: false },
];

export default function Analytics() {
  const [summary, setSummary] = useState<AnalyticsSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      setSummary(await api.analytics());
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load analytics.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const fixed = summary?.fixed;
  const rl = summary?.rl;

  const chartData = METRICS.filter((metric) => metric.key !== "avg_speed").map((metric) => ({
    metric: metric.label.replace(" length", "").replace(" emissions", ""),
    fixed: (fixed?.[metric.key as keyof typeof fixed] as number | null) ?? null,
    rl: (rl?.[metric.key as keyof typeof rl] as number | null) ?? null,
  }));

  return (
    <>
      <PageHeader
        eyebrow="Analytics"
        title="Fixed-time vs DQN"
        description="Comparisons use only completed experiments stored in the database. Each experiment is one SUMO run that was stopped normally."
        actions={
          <>
            <Button icon={RefreshCw} onClick={() => void load()} disabled={loading}>
              Refresh
            </Button>
            <a
              href={reportUrl("json")}
              target="_blank"
              rel="noreferrer"
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-white/10 bg-white/[0.04] px-4 text-xs font-medium text-slate-200 transition hover:bg-white/[0.08]"
            >
              <FileJson size={14} /> JSON report
            </a>
            <a
              href={reportUrl("csv")}
              className="inline-flex h-9 items-center gap-2 rounded-lg border border-accent-300/40 bg-accent-400 px-4 text-xs font-medium text-night-950 transition hover:bg-accent-300"
            >
              <FileSpreadsheet size={14} /> CSV report
            </a>
          </>
        }
      />

      {error && <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">{error}</div>}

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
        <Info size={14} className="mt-0.5 shrink-0 text-accent-300" />
        <p className="text-[11px] leading-relaxed text-slate-400">
          {summary?.note ?? "Loading the experiment summary from the database."}
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Fixed-time experiments"
          value={formatNumber(fixed?.experiments ?? 0, 0)}
          icon={Scale}
          hint={fixed?.avg_waiting_time != null ? `${formatNumber(fixed.avg_waiting_time, 1)} s average waiting` : "No completed run yet"}
        />
        <StatCard
          label="DQN experiments"
          value={formatNumber(rl?.experiments ?? 0, 0)}
          tone="emerald"
          icon={Scale}
          hint={rl?.avg_waiting_time != null ? `${formatNumber(rl.avg_waiting_time, 1)} s average waiting` : "No completed run yet"}
        />
        <StatCard
          label="Waiting time change"
          value={summary?.improvement?.avg_waiting_time != null ? `${formatNumber(summary.improvement.avg_waiting_time, 1)}%` : "—"}
          icon={summary?.improvement?.avg_waiting_time != null && summary.improvement.avg_waiting_time >= 0 ? ArrowDownRight : ArrowUpRight}
          tone={summary?.improvement?.avg_waiting_time != null && summary.improvement.avg_waiting_time >= 0 ? "emerald" : "amber"}
          hint={summary?.compared ? "DQN relative to fixed-time" : "Needs both modes"}
        />
        <StatCard
          label="Queue change"
          value={summary?.improvement?.avg_queue_length != null ? `${formatNumber(summary.improvement.avg_queue_length, 1)}%` : "—"}
          icon={summary?.improvement?.avg_queue_length != null && summary.improvement.avg_queue_length >= 0 ? ArrowDownRight : ArrowUpRight}
          tone={summary?.improvement?.avg_queue_length != null && summary.improvement.avg_queue_length >= 0 ? "emerald" : "amber"}
          hint={summary?.compared ? "DQN relative to fixed-time" : "Needs both modes"}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Panel title="Metric averages" subtitle="Averages of all completed experiments per control mode.">
          {summary && (fixed?.experiments || rl?.experiments) ? (
            <ComparisonChart data={chartData} />
          ) : (
            <EmptyState
              title="No completed experiments"
              description="Start a simulation, let it run and press Stop. Do this once with fixed-time control and once with the DQN controller."
            />
          )}
        </Panel>
        <Panel title="Experiment trend" subtitle="Average waiting time and queue length for recent completed runs.">
          <ExperimentTrendChart experiments={summary?.recent_experiments ?? []} />
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Metric detail" bodyClassName="px-0 pb-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[680px] border-collapse">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2">Metric</th>
                  <th className="table-head px-4 py-2">Fixed-time</th>
                  <th className="table-head px-4 py-2">DQN</th>
                  <th className="table-head px-4 py-2">Change</th>
                  <th className="table-head px-4 py-2">Better direction</th>
                </tr>
              </thead>
              <tbody>
                {METRICS.map((metric) => {
                  const base = fixed?.[metric.key as keyof typeof fixed] as number | null | undefined;
                  const optimized = rl?.[metric.key as keyof typeof rl] as number | null | undefined;
                  const change = summary?.improvement?.[metric.key];
                  return (
                    <tr key={metric.key} className="transition-colors hover:bg-white/[0.02]">
                      <td className="table-cell">{metric.label}</td>
                      <td className="table-cell font-mono text-[11px]">
                        {base != null ? `${formatNumber(base, 1)} ${metric.unit}` : "—"}
                      </td>
                      <td className="table-cell font-mono text-[11px]">
                        {optimized != null ? `${formatNumber(optimized, 1)} ${metric.unit}` : "—"}
                      </td>
                      <td className="table-cell font-mono text-[11px]">
                        {change != null ? (
                          <span className={change >= 0 ? "text-emerald-300" : "text-rose-300"}>
                            {change >= 0 ? "+" : ""}
                            {formatNumber(change, 1)}%
                          </span>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="table-cell text-[11px] text-slate-500">{metric.lower ? "Lower is better" : "Higher is better"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Recent completed experiments" bodyClassName="px-0 pb-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] border-collapse">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2">ID</th>
                  <th className="table-head px-4 py-2">Finished</th>
                  <th className="table-head px-4 py-2">Mode</th>
                  <th className="table-head px-4 py-2">Density</th>
                  <th className="table-head px-4 py-2">Waiting</th>
                  <th className="table-head px-4 py-2">Queue</th>
                  <th className="table-head px-4 py-2">Throughput</th>
                  <th className="table-head px-4 py-2">Congestion</th>
                </tr>
              </thead>
              <tbody>
                {(summary?.recent_experiments ?? []).length === 0 && (
                  <tr>
                    <td colSpan={8} className="px-4 py-8 text-center text-xs text-slate-500">
                      No completed experiments yet.
                    </td>
                  </tr>
                )}
                {(summary?.recent_experiments ?? []).map((experiment) => (
                  <tr key={experiment.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="table-cell font-mono text-[11px] text-slate-400">#{experiment.id}</td>
                    <td className="table-cell text-[11px] text-slate-400">{formatDateTime(experiment.completed_at ?? experiment.created_at)}</td>
                    <td className="table-cell">
                      <Badge tone={experiment.control_mode === "rl" ? "emerald" : "slate"}>
                        {experiment.control_mode === "rl" ? "DQN" : "Fixed"}
                      </Badge>
                    </td>
                    <td className="table-cell text-[11px]">{titleCase(experiment.density)}</td>
                    <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.avg_waiting_time, 1)} s</td>
                    <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.avg_queue_length, 2)}</td>
                    <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.throughput, 0)}</td>
                    <td className="table-cell text-[11px]">{titleCase(experiment.congestion_level)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>
    </>
  );
}
