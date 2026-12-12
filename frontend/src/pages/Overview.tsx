import { CircleDot, Gauge, Play, Square, Timer, TrafficCone, Waves } from "lucide-react";
import { Link } from "react-router-dom";
import { PageHeader } from "../components/Layout";
import IntersectionCanvas from "../components/IntersectionCanvas";
import { DensityChart, QueueBars, WaitingChart } from "../components/charts";
import { Badge, Button, CongestionGauge, EmptyState, Panel, SignalLights, StatCard } from "../components/ui";
import { useApp } from "../context/AppContext";
import { CONGESTION_TONE, formatClock, formatNumber, titleCase } from "../lib/format";

export default function Overview() {
  const { state, history, health, events, startSimulation, stopSimulation, setMode } = useApp();
  const metrics = state?.metrics;
  const running = Boolean(state?.running);

  return (
    <>
      <PageHeader
        eyebrow="Command center"
        title="Network overview"
        description="One four-way signalized intersection in SUMO, controlled either by its fixed-time program or by the trained DQN agent."
        actions={
          running ? (
            <Button variant="danger" icon={Square} onClick={() => void stopSimulation()}>
              Stop and save experiment
            </Button>
          ) : (
            <Button variant="primary" icon={Play} onClick={() => void startSimulation(state?.density ?? "medium")}>
              Start simulation
            </Button>
          )
        }
      />

      {health && !health.sumo_available && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          SUMO was not found on this machine. The dashboard cannot run a real simulation. Install SUMO and set{" "}
          <code className="rounded bg-black/30 px-1">SUMO_HOME</code> in the backend environment.
        </div>
      )}
      {state?.error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
          Simulation error: {state.error}
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Vehicles on network"
          value={formatNumber(metrics?.vehicle_count ?? 0, 0)}
          unit="veh"
          icon={TrafficCone}
          hint={`${formatNumber(metrics?.arrived_total ?? 0, 0)} vehicles completed their trip`}
        />
        <StatCard
          label="Average waiting"
          value={formatNumber(metrics?.avg_waiting_time ?? 0, 1)}
          unit="s"
          icon={Timer}
          tone={(metrics?.avg_waiting_time ?? 0) > 40 ? "rose" : "cyan"}
          hint="Mean accumulated waiting time of vehicles on approach"
        />
        <StatCard
          label="Average queue"
          value={formatNumber(metrics?.avg_queue_length ?? 0, 1)}
          unit="veh"
          icon={Waves}
          tone={(metrics?.avg_queue_length ?? 0) >= 10 ? "rose" : "emerald"}
          hint="Vehicles below 0.5 m/s on the four approaches"
        />
        <StatCard
          label="Congestion index"
          value={formatNumber(metrics?.congestion_score ?? 0, 0)}
          unit="%"
          icon={Gauge}
          tone={metrics?.congestion_level === "severe" || metrics?.congestion_level === "high" ? "rose" : "emerald"}
          hint={`Level: ${titleCase(metrics?.congestion_level ?? "low")}`}
          footer={
            <div className="flex items-center justify-between text-[11px] text-slate-500">
              <span>Sim clock</span>
              <span className="font-mono text-slate-300">{formatClock(state?.sim_time ?? 0)}</span>
            </div>
          }
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.6fr)_minmax(0,1fr)]">
        <Panel
          title="Live intersection"
          subtitle="Vehicle positions are read from TraCI at every decision step."
          actions={<Badge tone={running ? "emerald" : "slate"} dot>{running ? (state?.paused ? "paused" : "running") : "idle"}</Badge>}
          bodyClassName="px-3 pb-3"
        >
          <IntersectionCanvas state={state} height={430} />
          <div className="mt-3 grid gap-3 px-2 sm:grid-cols-2">
            <div>
              <p className="eyebrow mb-2">Queue per approach</p>
              <QueueBars queues={state?.queues ?? {}} height={150} />
            </div>
            <div>
              <p className="eyebrow mb-2">Signal heads</p>
              <SignalLights lights={state?.signal?.lights ?? { north: "red", south: "red", east: "red", west: "red" }} compact />
              <p className="mt-2 text-[11px] leading-relaxed text-slate-500">
                Phase <span className="font-mono text-slate-300">{state?.signal?.phase ?? "—"}</span> ·{" "}
                {formatNumber(state?.signal?.remaining ?? 0, 0)}s remaining
              </p>
            </div>
          </div>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Congestion" subtitle="Derived from the measured average queue length.">
            <CongestionGauge score={metrics?.congestion_score ?? 0} level={metrics?.congestion_level ?? "low"} />
            <div className="mt-3 grid grid-cols-3 gap-2 text-center">
              {[
                { label: "Waiting", value: `${formatNumber(metrics?.avg_waiting_time ?? 0, 1)} s` },
                { label: "Speed", value: `${formatNumber(metrics?.avg_speed ?? 0, 1)} m/s` },
                { label: "CO₂", value: `${formatNumber(metrics?.co2_emissions ?? 0, 0)} g` },
              ].map((item) => (
                <div key={item.label} className="rounded-lg border border-white/5 bg-night-900/60 px-2 py-2">
                  <p className="text-[10px] uppercase tracking-wider text-slate-500">{item.label}</p>
                  <p className="mt-0.5 font-mono text-[11px] text-slate-200">{item.value}</p>
                </div>
              ))}
            </div>
          </Panel>

          <Panel title="Controller" subtitle="The mode change is applied to the running SUMO controller immediately.">
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => void setMode("fixed")}
                className={`rounded-lg border px-3 py-3 text-left transition ${
                  state?.mode === "fixed"
                    ? "border-accent-400/40 bg-accent-400/10"
                    : "border-white/10 bg-night-900/60 hover:border-white/20"
                }`}
              >
                <p className="text-xs font-medium text-slate-200">Fixed-time</p>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500">SUMO program: 32 s green each way.</p>
              </button>
              <button
                type="button"
                onClick={() => void setMode("rl")}
                className={`rounded-lg border px-3 py-3 text-left transition ${
                  state?.mode === "rl"
                    ? "border-emerald-400/40 bg-emerald-400/10"
                    : "border-white/10 bg-night-900/60 hover:border-white/20"
                }`}
              >
                <p className="text-xs font-medium text-slate-200">DQN adaptive</p>
                <p className="mt-1 text-[10px] leading-relaxed text-slate-500">Agent picks NS, EW or hold.</p>
              </button>
            </div>
            <div className="mt-3 space-y-2 text-[11px]">
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Model loaded</span>
                <Badge tone={state?.agent?.model_loaded ? "emerald" : "slate"}>
                  {state?.agent?.model_loaded ? "yes" : "no"}
                </Badge>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Episodes trained</span>
                <span className="font-mono text-slate-200">{formatNumber(state?.agent?.episodes_trained ?? 0, 0)}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Epsilon</span>
                <span className="font-mono text-slate-200">
                  {state?.agent?.epsilon !== undefined ? formatNumber(state.agent.epsilon, 3) : "—"}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-slate-500">Experiment</span>
                <span className="font-mono text-slate-200">#{state?.experiment_id ?? "—"}</span>
              </div>
            </div>
            <Link
              to="/signal"
              className="mt-3 flex items-center justify-center gap-1.5 rounded-lg border border-white/10 py-2 text-[11px] text-slate-300 transition hover:border-accent-400/30 hover:text-accent-200"
            >
              <CircleDot size={12} /> Open signal control
            </Link>
          </Panel>

          <Panel title="Event feed" subtitle="Written by the simulation thread." bodyClassName="px-4 pb-4">
            <div className="max-h-52 space-y-2 overflow-y-auto">
              {events.length === 0 && <p className="text-xs text-slate-500">No events yet.</p>}
              {events.slice(0, 8).map((event, index) => (
                <div key={`${event.time}-${index}`} className="flex items-start gap-2 border-b border-white/5 pb-2 last:border-0">
                  <span
                    className={`mt-1 h-1.5 w-1.5 shrink-0 rounded-full ${
                      event.level === "error" ? "bg-rose-400" : event.level === "warning" ? "bg-amber-300" : "bg-emerald-400"
                    }`}
                  />
                  <div>
                    <p className="text-[11px] leading-relaxed text-slate-300">{event.message}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-600">{event.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-2">
        <Panel title="Vehicle density" subtitle="Vehicles present in the network over simulation time.">
          <DensityChart data={history} />
        </Panel>
        <Panel title="Waiting time and queue" subtitle="Sampled from TraCI every few simulated seconds.">
          <WaitingChart data={history} />
        </Panel>
      </div>

      {!state?.running && state?.step_count === 0 && (
        <div className="mt-4">
          <Panel title="No run in progress">
            <EmptyState
              icon={Play}
              title="Start a real SUMO run"
              description="This dashboard shows only measured values. Start the simulation to fill the charts, queues and experiment record."
              action={
                <Button variant="primary" icon={Play} onClick={() => void startSimulation("medium")}>
                  Start simulation
                </Button>
              }
            />
          </Panel>
        </div>
      )}

      <p className={`mt-4 text-[10px] ${CONGESTION_TONE[metrics?.congestion_level ?? "low"] ?? "text-slate-500"}`}>
        Congestion thresholds come from Settings and are applied to the measured average queue.
      </p>
    </>
  );
}
