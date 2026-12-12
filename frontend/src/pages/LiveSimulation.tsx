import { useMemo, useState } from "react";
import {
  CarFront,
  Gauge,
  Pause,
  Play,
  RotateCcw,
  Square,
  Timer,
  TrafficCone,
  Waves,
} from "lucide-react";
import { PageHeader } from "../components/Layout";
import IntersectionCanvas from "../components/IntersectionCanvas";
import { DensityChart, QueueBars, ThroughputChart, WaitingChart } from "../components/charts";
import { Badge, Button, Panel, ProgressBar, Segmented, SignalLights, StatCard } from "../components/ui";
import { useApp } from "../context/AppContext";
import { formatClock, formatNumber, titleCase } from "../lib/format";
import type { ControlMode, Density } from "../types";

const DENSITIES: { value: Density; label: string }[] = [
  { value: "low", label: "Low" },
  { value: "medium", label: "Medium" },
  { value: "high", label: "High" },
];

export default function LiveSimulation() {
  const {
    state,
    history,
    events,
    startSimulation,
    pauseSimulation,
    resumeSimulation,
    resetSimulation,
    stopSimulation,
    setMode,
  } = useApp();
  const [density, setDensity] = useState<Density>(state?.density ?? "medium");
  const metrics = state?.metrics;
  const running = Boolean(state?.running);

  const queueTotal = useMemo(() => {
    const queues: Record<string, number> = state?.queues ?? {};
    return Object.values(queues).reduce((sum, value) => sum + value, 0);
  }, [state?.queues]);

  return (
    <>
      <PageHeader
        eyebrow="Live simulation"
        title="SUMO intersection run"
        description="Every value on this page is read from the running SUMO process with TraCI. Stop saves the run as an experiment."
        actions={
          <>
            <Segmented<ControlMode>
              value={state?.mode ?? "fixed"}
              onChange={(mode) => void setMode(mode)}
              options={[
                { value: "fixed", label: "Fixed-time" },
                { value: "rl", label: "DQN" },
              ]}
            />
            {!running ? (
              <Button variant="primary" icon={Play} onClick={() => void startSimulation(density)}>
                Start
              </Button>
            ) : (
              <>
                {state?.paused ? (
                  <Button icon={Play} onClick={() => void resumeSimulation()}>
                    Resume
                  </Button>
                ) : (
                  <Button icon={Pause} onClick={() => void pauseSimulation()}>
                    Pause
                  </Button>
                )}
                <Button icon={RotateCcw} onClick={() => void resetSimulation()}>
                  Reset
                </Button>
                <Button variant="danger" icon={Square} onClick={() => void stopSimulation()}>
                  Stop
                </Button>
              </>
            )}
          </>
        }
      />

      {state?.error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          {state.error}
        </div>
      )}

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1.55fr)_minmax(0,1fr)]">
        <Panel
          title="Network view"
          subtitle={`Density profile: ${titleCase(state?.density ?? density)} · step ${formatNumber(state?.step_count ?? 0, 0)}`}
          actions={<Badge tone={running ? (state?.paused ? "amber" : "emerald") : "slate"} dot>{running ? (state?.paused ? "paused" : "live") : "idle"}</Badge>}
          bodyClassName="px-3 pb-3"
        >
          <IntersectionCanvas state={state} height={470} />
          <div className="mt-3 flex flex-wrap items-center justify-between gap-3 px-2 text-[11px] text-slate-500">
            <span>
              Sim clock <span className="font-mono text-slate-300">{formatClock(state?.sim_time ?? 0)}</span>
            </span>
            <span>
              Wall time <span className="font-mono text-slate-300">{formatClock(state?.wall_elapsed ?? 0)}</span>
            </span>
            <span>
              Experiment <span className="font-mono text-slate-300">#{state?.experiment_id ?? "—"}</span> ·{" "}
              {formatClock(state?.experiment_elapsed ?? 0)}
            </span>
          </div>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Run controls" subtitle="The demand profile applies to the next start.">
            <p className="eyebrow mb-2">Demand profile</p>
            <div className="grid grid-cols-3 gap-2">
              {DENSITIES.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  onClick={() => setDensity(option.value)}
                  className={`rounded-lg border px-3 py-2 text-xs font-medium transition ${
                    density === option.value
                      ? "border-accent-400/40 bg-accent-400/10 text-accent-200"
                      : "border-white/10 bg-night-900/60 text-slate-400 hover:border-white/20"
                  }`}
                >
                  {option.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[10px] leading-relaxed text-slate-500">
              Custom per-approach flows can be set in Settings. When a run is active, the current density is{" "}
              {titleCase(state?.density ?? "medium")}.
            </p>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <Button variant="primary" icon={Play} disabled={running} onClick={() => void startSimulation(density)}>
                Start
              </Button>
              <Button icon={Square} disabled={!running} onClick={() => void stopSimulation()}>
                Stop and save
              </Button>
            </div>
          </Panel>

          <Panel title="Signal state" subtitle="Explicit yellow and all-red stages guard every switch.">
            <SignalLights lights={state?.signal?.lights ?? { north: "red", south: "red", east: "red", west: "red" }} />
            <div className="mt-3 space-y-2 text-[11px]">
              <div className="flex justify-between">
                <span className="text-slate-500">Phase</span>
                <span className="font-mono text-slate-200">{state?.signal?.phase ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Stage</span>
                <span className="font-mono text-slate-200">{state?.signal?.stage ?? "—"}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Green elapsed</span>
                <span className="font-mono text-slate-200">{formatNumber(state?.signal?.green_elapsed ?? 0, 1)} s</span>
              </div>
              <div className="flex justify-between">
                <span className="text-slate-500">Strategy</span>
                <span className="font-mono text-slate-200">{state?.signal?.strategy ?? "—"}</span>
              </div>
            </div>
            <div className="mt-3">
              <ProgressBar value={state?.signal?.green_elapsed ?? 0} max={45} tone="emerald" />
            </div>
          </Panel>

          <Panel title="Queues" subtitle={`${queueTotal} vehicles are queued across the four approaches.`}>
            <QueueBars queues={state?.queues ?? {}} height={170} />
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Vehicles" value={formatNumber(metrics?.vehicle_count ?? 0, 0)} unit="veh" icon={CarFront} />
        <StatCard label="Arrived" value={formatNumber(metrics?.arrived_total ?? 0, 0)} unit="veh" icon={TrafficCone} tone="emerald" />
        <StatCard label="Avg waiting" value={formatNumber(metrics?.avg_waiting_time ?? 0, 1)} unit="s" icon={Timer} tone="amber" />
        <StatCard label="Avg queue" value={formatNumber(metrics?.avg_queue_length ?? 0, 1)} unit="veh" icon={Waves} tone="rose" />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Density over time" subtitle="Vehicles currently inside the network.">
          <DensityChart data={history} />
        </Panel>
        <Panel title="Waiting and queue" subtitle="Average waiting time and average queue length.">
          <WaitingChart data={history} />
        </Panel>
        <Panel title="Throughput" subtitle="Completed vehicles per minute, computed from arrived counts.">
          <ThroughputChart data={history} />
        </Panel>
        <Panel title="Event log" subtitle="Newest first.">
          <div className="max-h-[220px] space-y-2 overflow-y-auto">
            {events.length === 0 && <p className="text-xs text-slate-500">No events recorded yet.</p>}
            {events.map((event, index) => (
              <div key={`${event.time}-${index}`} className="flex items-start gap-2 border-b border-white/5 pb-2 last:border-0">
                <span
                  className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                    event.level === "error" ? "bg-rose-400" : event.level === "warning" ? "bg-amber-300" : "bg-emerald-400"
                  }`}
                />
                <div>
                  <p className="text-[11px] leading-relaxed text-slate-300">{event.message}</p>
                  <p className="mt-0.5 font-mono text-[10px] text-slate-600">
                    {event.time}
                    {event.sim_time !== undefined ? ` · T+${formatClock(event.sim_time)}` : ""}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <p className="mt-3 flex items-center gap-1.5 text-[10px] text-slate-600">
        <Gauge size={11} /> Congestion level: {titleCase(metrics?.congestion_level ?? "low")} · score{" "}
        {formatNumber(metrics?.congestion_score ?? 0, 0)}%
      </p>
    </>
  );
}
