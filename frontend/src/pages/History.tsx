import { Fragment, useEffect, useMemo, useState } from "react";
import { ChevronDown, RefreshCw, Trash2 } from "lucide-react";
import { PageHeader } from "../components/Layout";
import { Badge, Button, Panel, Segmented } from "../components/ui";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatDateTime, formatNumber, titleCase } from "../lib/format";
import type { Experiment } from "../types";

type Filter = "all" | "fixed" | "rl" | "running";

export default function History() {
  const { notify } = useApp();
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState<Filter>("all");
  const [openId, setOpenId] = useState<number | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    setError(null);
    try {
      const response = await api.experiments();
      setExperiments(response.experiments);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Could not load experiments.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void load();
  }, []);

  const filtered = useMemo(() => {
    if (filter === "all") return experiments;
    if (filter === "running") return experiments.filter((item) => item.status !== "completed");
    return experiments.filter((item) => item.control_mode === filter);
  }, [experiments, filter]);

  const remove = async (id: number) => {
    try {
      await api.deleteExperiment(id);
      setExperiments((previous) => previous.filter((item) => item.id !== id));
      notify(`Experiment #${id} deleted.`, "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Delete failed.");
    }
  };

  return (
    <>
      <PageHeader
        eyebrow="Experiment history"
        title="Recorded SUMO runs"
        description="Each run is written to the database when the simulation stops or the control mode changes. These rows drive every comparison in the dashboard."
        actions={
          <Button icon={RefreshCw} onClick={() => void load()} disabled={loading}>
            Refresh
          </Button>
        }
      />

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <Segmented<Filter>
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: `All (${experiments.length})` },
            { value: "fixed", label: "Fixed-time" },
            { value: "rl", label: "DQN" },
            { value: "running", label: "Open" },
          ]}
        />
        <span className="text-[11px] text-slate-500">
          {filtered.length} experiment{filtered.length === 1 ? "" : "s"} shown
        </span>
      </div>

      {error && <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">{error}</div>}

      <Panel bodyClassName="px-0 pb-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] border-collapse">
            <thead>
              <tr>
                <th className="table-head px-4 py-2">ID</th>
                <th className="table-head px-4 py-2">Started</th>
                <th className="table-head px-4 py-2">Mode</th>
                <th className="table-head px-4 py-2">Density</th>
                <th className="table-head px-4 py-2">Status</th>
                <th className="table-head px-4 py-2">Waiting</th>
                <th className="table-head px-4 py-2">Queue</th>
                <th className="table-head px-4 py-2">Throughput</th>
                <th className="table-head px-4 py-2">Duration</th>
                <th className="table-head px-4 py-2" />
              </tr>
            </thead>
            <tbody>
              {filtered.length === 0 && (
                <tr>
                  <td colSpan={10} className="px-4 py-10 text-center text-xs text-slate-500">
                    {loading ? "Loading experiments…" : "No experiments yet. Start a simulation and press Stop to create one."}
                  </td>
                </tr>
              )}
              {filtered.map((experiment) => {
                const open = openId === experiment.id;
                return (
                  <Fragment key={experiment.id}>
                    <tr
                      className="cursor-pointer transition-colors hover:bg-white/[0.02]"
                      onClick={() => setOpenId(open ? null : experiment.id)}
                    >
                      <td className="table-cell font-mono text-[11px] text-slate-400">#{experiment.id}</td>
                      <td className="table-cell text-[11px] text-slate-400">{formatDateTime(experiment.created_at)}</td>
                      <td className="table-cell">
                        <Badge tone={experiment.control_mode === "rl" ? "emerald" : "slate"}>
                          {experiment.control_mode === "rl" ? "DQN" : "Fixed"}
                        </Badge>
                      </td>
                      <td className="table-cell text-[11px]">{titleCase(experiment.density)}</td>
                      <td className="table-cell">
                        <Badge tone={experiment.status === "completed" ? "cyan" : "amber"}>{titleCase(experiment.status)}</Badge>
                      </td>
                      <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.avg_waiting_time, 1)} s</td>
                      <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.avg_queue_length, 2)}</td>
                      <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.throughput, 0)}</td>
                      <td className="table-cell font-mono text-[11px]">{formatNumber(experiment.duration_seconds, 0)} s</td>
                      <td className="table-cell text-right">
                        <div className="flex items-center justify-end gap-1">
                          <ChevronDown size={14} className={`text-slate-500 transition ${open ? "rotate-180" : ""}`} />
                          <button
                            type="button"
                            className="rounded p-1 text-slate-500 transition hover:bg-rose-500/10 hover:text-rose-300"
                            aria-label={`Delete experiment ${experiment.id}`}
                            onClick={(event) => {
                              event.stopPropagation();
                              void remove(experiment.id);
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                    {open && (
                      <tr>
                        <td colSpan={10} className="border-t border-white/5 bg-night-950/50 px-4 py-4">
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                            {[
                              { label: "Completed", value: formatDateTime(experiment.completed_at) },
                              { label: "Total vehicles", value: formatNumber(experiment.total_vehicles, 0) },
                              { label: "Avg travel time", value: experiment.avg_travel_time != null ? `${formatNumber(experiment.avg_travel_time, 1)} s` : "not recorded" },
                              { label: "CO₂", value: `${formatNumber(experiment.co2_emissions, 0)} g` },
                              { label: "Avg speed", value: `${formatNumber(experiment.avg_speed, 2)} m/s` },
                              { label: "Congestion", value: titleCase(experiment.congestion_level) },
                              { label: "Notes", value: experiment.notes || "—" },
                              {
                                label: "Demand (veh/h)",
                                value:
                                  experiment.demand && Object.keys(experiment.demand).length > 0
                                    ? Object.entries(experiment.demand)
                                        .map(([direction, value]) => `${direction.slice(0, 1).toUpperCase()} ${value}`)
                                        .join(" · ")
                                    : "—",
                              },
                            ].map((item) => (
                              <div key={item.label} className="rounded-lg border border-white/5 bg-night-900/60 px-3 py-2">
                                <p className="text-[10px] uppercase tracking-wider text-slate-500">{item.label}</p>
                                <p className="mt-0.5 font-mono text-[11px] text-slate-200">{item.value}</p>
                              </div>
                            ))}
                          </div>
                        </td>
                      </tr>
                    )}
                  </Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>

      <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
        Deleting an experiment also removes it from the analytics averages. Open runs are finished by the backend when the
        simulation stops.
      </p>
    </>
  );
}

