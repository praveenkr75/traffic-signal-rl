import { ArrowLeftRight, Hourglass, PauseCircle, Play, ShieldCheck, SlidersHorizontal } from "lucide-react";
import { PageHeader } from "../components/Layout";
import { QueueBars } from "../components/charts";
import { Badge, Button, Panel, ProgressBar, Segmented, SignalLights, StatCard } from "../components/ui";
import { useApp } from "../context/AppContext";
import { formatNumber, titleCase } from "../lib/format";
import type { ControlMode } from "../types";

const PHASE_PROGRAM = [
  { phase: "Phase 0", name: "North–South green", duration: "32 s", state: "gGGGgGGGrrrrrrrr", tone: "emerald" as const },
  { phase: "Phase 1", name: "North–South yellow", duration: "4 s", state: "yyyyyyyyrrrrrrrr", tone: "amber" as const },
  { phase: "Phase 2", name: "All-red clearance", duration: "2 s", state: "rrrrrrrrrrrrrrrr", tone: "rose" as const },
  { phase: "Phase 3", name: "East–West green", duration: "32 s", state: "rrrrrrrrgGGGgGGG", tone: "emerald" as const },
  { phase: "Phase 4", name: "East–West yellow", duration: "4 s", state: "rrrrrrrryyyyyyyy", tone: "amber" as const },
  { phase: "Phase 5", name: "All-red clearance", duration: "2 s", state: "rrrrrrrrrrrrrrrr", tone: "rose" as const },
];

const ACTIONS = [
  { code: "0", name: "North–South green", detail: "Serve the north and south approaches." },
  { code: "1", name: "East–West green", detail: "Serve the east and west approaches." },
  { code: "2", name: "Maintain current phase", detail: "Keep the current green if it is still healthy." },
];

export default function SignalControl() {
  const { state, settings, startSimulation, setMode } = useApp();
  const safety = settings?.safety;
  const reward = settings?.reward;
  const signal = state?.signal;
  const running = Boolean(state?.running);

  return (
    <>
      <PageHeader
        eyebrow="Signal control"
        title="Adaptive signal controller"
        description="The controller maps the DQN action to a SUMO phase state. Yellow and all-red stages are always inserted before a conflicting green."
        actions={
          <Segmented<ControlMode>
            value={state?.mode ?? "fixed"}
            onChange={(mode) => void setMode(mode)}
            options={[
              { value: "fixed", label: "Fixed-time" },
              { value: "rl", label: "DQN adaptive" },
            ]}
          />
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Active phase" value={signal?.phase ?? "—"} icon={SlidersHorizontal} hint={titleCase(signal?.stage ?? "idle")} />
        <StatCard
          label="Time in stage"
          value={formatNumber(signal?.green_elapsed ?? 0, 1)}
          unit="s"
          icon={Hourglass}
          tone="amber"
          hint={`${formatNumber(signal?.remaining ?? 0, 0)} s remaining before the next check`}
        />
        <StatCard
          label="Safety window"
          value={`${formatNumber(safety?.min_green ?? 10, 0)}–${formatNumber(safety?.max_green ?? 45, 0)}`}
          unit="s"
          icon={ShieldCheck}
          tone="emerald"
          hint={`Yellow ${formatNumber(safety?.yellow_time ?? 4, 0)} s · all-red ${formatNumber(safety?.all_red_time ?? 2, 0)} s`}
        />
        <StatCard
          label="Phase switches"
          value={formatNumber(state?.agent?.switches ?? 0, 0)}
          icon={ArrowLeftRight}
          hint={state?.mode === "rl" ? "Decisions that changed the served direction" : "Fixed program does not count switches"}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)]">
        <Panel title="Current signal heads" subtitle="Read from the live TLS state string.">
          <SignalLights lights={signal?.lights ?? { north: "red", south: "red", east: "red", west: "red" }} />
          <div className="mt-4 space-y-2 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-500">Controller strategy</span>
              <span className="font-mono text-slate-200">{signal?.strategy ?? "idle"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Phase index</span>
              <span className="font-mono text-slate-200">{signal?.index ?? "—"}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Model loaded</span>
              <Badge tone={state?.agent?.model_loaded ? "emerald" : "slate"}>{state?.agent?.model_loaded ? "yes" : "no"}</Badge>
            </div>
          </div>
          <div className="mt-3 rounded-lg border border-white/5 bg-night-950/60 px-3 py-2">
            <p className="eyebrow mb-1">TLS state string</p>
            <code className="break-all font-mono text-[11px] text-accent-300">{signal?.state_string ?? "—"}</code>
          </div>
          {!running && (
            <Button className="mt-3 w-full" variant="primary" icon={Play} onClick={() => void startSimulation(state?.density ?? "medium")}>
              Start simulation to drive the signals
            </Button>
          )}
          {running && state?.paused && (
            <p className="mt-3 flex items-center gap-1.5 text-[11px] text-amber-200">
              <PauseCircle size={12} /> Paused — the controller holds the current stage.
            </p>
          )}
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Agent action space" subtitle="Three discrete actions, checked against min/max green before they reach SUMO.">
            <div className="space-y-2">
              {ACTIONS.map((action) => (
                <div key={action.code} className="flex items-start gap-3 rounded-lg border border-white/5 bg-night-900/60 px-3 py-2">
                  <span className="mt-0.5 grid h-6 w-6 shrink-0 place-items-center rounded-md bg-accent-400/10 font-mono text-[11px] text-accent-200">
                    {action.code}
                  </span>
                  <div>
                    <p className="text-xs font-medium text-slate-200">{action.name}</p>
                    <p className="mt-0.5 text-[11px] leading-relaxed text-slate-500">{action.detail}</p>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-3 rounded-lg border border-white/5 bg-night-950/60 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              Reward = −(α · total queue + β · average waiting) − penalty on a switch. Current weights: α ={" "}
              <span className="font-mono text-slate-300">{formatNumber(reward?.queue_weight ?? 0.6, 2)}</span>, β ={" "}
              <span className="font-mono text-slate-300">{formatNumber(reward?.wait_weight ?? 0.15, 2)}</span>, switch penalty ={" "}
              <span className="font-mono text-slate-300">{formatNumber(reward?.switch_penalty ?? 3, 1)}</span>.
            </div>
          </Panel>

          <Panel title="Approach queues" subtitle="The observation of the agent uses these four values.">
            <QueueBars queues={state?.queues ?? {}} height={170} />
            <div className="mt-2">
              <ProgressBar value={state?.agent?.switches ?? 0} max={Math.max(10, state?.agent?.switches ?? 10)} tone="violet" />
            </div>
          </Panel>
        </div>
      </div>

      <div className="mt-4">
        <Panel title="Fixed-time program (SUMO tlLogic)" subtitle="Used when the controller mode is fixed-time. This program is defined in the network file." bodyClassName="px-0 pb-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] border-collapse">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2">Phase</th>
                  <th className="table-head px-4 py-2">Stage</th>
                  <th className="table-head px-4 py-2">Duration</th>
                  <th className="table-head px-4 py-2">State string</th>
                </tr>
              </thead>
              <tbody>
                {PHASE_PROGRAM.map((row) => (
                  <tr key={`${row.phase}-${row.name}`} className="transition-colors hover:bg-white/[0.02]">
                    <td className="table-cell font-mono text-[11px] text-slate-400">{row.phase}</td>
                    <td className="table-cell">
                      <Badge tone={row.tone}>{row.name}</Badge>
                    </td>
                    <td className="table-cell font-mono text-[11px]">{row.duration}</td>
                    <td className="table-cell">
                      <code className="font-mono text-[11px] text-accent-300">{row.state}</code>
                    </td>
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
