import { useEffect, useState } from "react";
import { Check, Info, RotateCcw, Save } from "lucide-react";
import { PageHeader } from "../components/Layout";
import { Button, Panel } from "../components/ui";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatNumber } from "../lib/format";
import type { AppSettings, Density } from "../types";

type NumberFieldProps = {
  label: string;
  hint?: string;
  value: number;
  step?: number;
  min?: number;
  max?: number;
  onChange: (value: number) => void;
};

function NumberField({ label, hint, value, step = 0.1, min, max, onChange }: NumberFieldProps) {
  return (
    <label className="block">
      <span className="field-label mb-1.5 block">{label}</span>
      <input
        type="number"
        className="input"
        step={step}
        min={min}
        max={max}
        value={value}
        onChange={(event) => {
          const next = Number(event.target.value);
          if (!Number.isNaN(next)) onChange(next);
        }}
      />
      {hint && <span className="mt-1 block text-[10px] leading-relaxed text-slate-600">{hint}</span>}
    </label>
  );
}

export default function Settings() {
  const { settings, refreshSettings, refreshHealth, health, notify } = useApp();
  const [draft, setDraft] = useState<AppSettings | null>(settings);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (settings) setDraft(settings);
  }, [settings]);

  const patch = <K extends keyof AppSettings>(key: K, value: AppSettings[K]) => {
    setDraft((previous) => (previous ? { ...previous, [key]: value } : previous));
  };

  const save = async () => {
    if (!draft) return;
    setSaving(true);
    try {
      await api.updateSettings(draft as unknown as Record<string, unknown>);
      await refreshSettings();
      notify("Settings saved. New reward weights apply to the next decision.", "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not save settings.");
    } finally {
      setSaving(false);
    }
  };

  const reset = async () => {
    setSaving(true);
    try {
      const response = await api.resetSettings();
      setDraft(response.settings);
      await refreshSettings();
      notify("Settings restored to defaults.", "success");
    } catch (cause) {
      notify(cause instanceof Error ? cause.message : "Could not reset settings.");
    } finally {
      setSaving(false);
    }
  };

  if (!draft) {
    return (
      <>
        <PageHeader title="Settings" description="Runtime configuration for the simulation and the agent." />
        <Panel>
          <p className="text-xs text-slate-500">Loading settings from the backend…</p>
        </Panel>
      </>
    );
  }

  const safety = draft.safety;
  const reward = draft.reward;
  const congestion = draft.congestion;
  const rl = draft.rl;

  return (
    <>
      <PageHeader
        eyebrow="Configuration"
        title="Settings"
        description="These values are stored on the backend and used by the running simulation and the DQN agent."
        actions={
          <>
            <Button icon={RotateCcw} onClick={() => void reset()} disabled={saving}>
              Restore defaults
            </Button>
            <Button variant="primary" icon={Save} onClick={() => void save()} disabled={saving}>
              {saving ? "Saving…" : "Save settings"}
            </Button>
          </>
        }
      />

      <div className="mb-4 flex items-start gap-2 rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
        <Info size={14} className="mt-0.5 shrink-0 text-accent-300" />
        <div className="text-[11px] leading-relaxed text-slate-400">
          <p>Backend: {health?.backend ?? "unknown"} · Database: {health?.database ?? "unknown"} · TraCI: {health?.traci_available ? "available" : "missing"}</p>
          <p className="mt-0.5 text-slate-600">{health?.sumo_version ?? "SUMO version not reported"}</p>
        </div>
        <Button size="sm" className="ml-auto" onClick={() => void refreshHealth()}>
          Recheck
        </Button>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <Panel title="Signal safety" subtitle="Applied by the controller before any phase change.">
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField label="Minimum green (s)" value={safety.min_green ?? 10} step={1} min={1} onChange={(value) => patch("safety", { ...safety, min_green: value })} />
            <NumberField label="Maximum green (s)" value={safety.max_green ?? 45} step={1} min={1} onChange={(value) => patch("safety", { ...safety, max_green: value })} />
            <NumberField label="Yellow time (s)" value={safety.yellow_time ?? 4} step={1} min={0} onChange={(value) => patch("safety", { ...safety, yellow_time: value })} />
            <NumberField label="All-red clearance (s)" value={safety.all_red_time ?? 2} step={1} min={0} onChange={(value) => patch("safety", { ...safety, all_red_time: value })} />
            <NumberField
              label="Decision interval (s)"
              value={safety.decision_interval ?? 5}
              step={1}
              min={1}
              hint="Simulated seconds between two agent decisions."
              onChange={(value) => patch("safety", { ...safety, decision_interval: value })}
            />
          </div>
        </Panel>

        <Panel title="Reward weights" subtitle="R(t) = −(α · total queue + β · average waiting) − switch penalty.">
          <div className="grid gap-3 sm:grid-cols-2">
            <NumberField label="Queue weight α" value={reward.queue_weight ?? 0.6} step={0.05} min={0} onChange={(value) => patch("reward", { ...reward, queue_weight: value })} />
            <NumberField label="Waiting weight β" value={reward.wait_weight ?? 0.15} step={0.05} min={0} onChange={(value) => patch("reward", { ...reward, wait_weight: value })} />
            <NumberField label="Switch penalty" value={reward.switch_penalty ?? 3} step={0.5} min={0} onChange={(value) => patch("reward", { ...reward, switch_penalty: value })} />
          </div>
          <div className="mt-3 rounded-lg border border-white/5 bg-night-950/60 px-3 py-2 font-mono text-[11px] text-accent-300">
            R = −({formatNumber(reward.queue_weight ?? 0.6, 2)} · Q + {formatNumber(reward.wait_weight ?? 0.15, 2)} · W) − {formatNumber(reward.switch_penalty ?? 3, 1)} · switch
          </div>
        </Panel>

        <Panel title="Congestion thresholds" subtitle="Average queue length that marks each congestion level.">
          <div className="grid gap-3 sm:grid-cols-3">
            <NumberField label="Moderate (veh)" value={congestion.moderate ?? 5} step={1} min={1} onChange={(value) => patch("congestion", { ...congestion, moderate: value })} />
            <NumberField label="High (veh)" value={congestion.high ?? 10} step={1} min={1} onChange={(value) => patch("congestion", { ...congestion, high: value })} />
            <NumberField label="Severe (veh)" value={congestion.severe ?? 18} step={1} min={1} onChange={(value) => patch("congestion", { ...congestion, severe: value })} />
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
            Keep the thresholds in increasing order. The dashboard colours follow these values.
          </p>
        </Panel>

        <Panel title="Default demand" subtitle="Used when a simulation starts without a custom demand.">
          <div className="grid gap-3 sm:grid-cols-3">
            {(["low", "medium", "high"] as Density[]).map((option) => (
              <button
                key={option}
                type="button"
                onClick={() => patch("density", option)}
                className={`rounded-lg border px-3 py-3 text-left transition ${
                  draft.density === option ? "border-accent-400/40 bg-accent-400/10" : "border-white/10 bg-night-900/60 hover:border-white/20"
                }`}
              >
                <p className="text-xs font-medium capitalize text-slate-200">{option}</p>
                <p className="mt-0.5 text-[10px] text-slate-500">
                  {option === "low" ? "Light flow" : option === "medium" ? "Normal flow" : "Heavy flow"}
                </p>
                {draft.density === option && <Check size={12} className="mt-2 text-accent-300" />}
              </button>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-relaxed text-slate-600">
            Custom per-approach demand is available from the Live Simulation page through the API field{" "}
            <code className="rounded bg-black/30 px-1">custom_demand</code>.
          </p>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="DQN hyperparameters" subtitle="Used when a new training run starts.">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <NumberField label="Gamma" value={rl.gamma ?? 0.95} step={0.01} min={0} max={1} onChange={(value) => patch("rl", { ...rl, gamma: value })} />
            <NumberField label="Learning rate" value={rl.learning_rate ?? 0.001} step={0.0001} min={0} onChange={(value) => patch("rl", { ...rl, learning_rate: value })} />
            <NumberField label="Batch size" value={rl.batch_size ?? 64} step={1} min={1} onChange={(value) => patch("rl", { ...rl, batch_size: value })} />
            <NumberField label="Replay buffer" value={rl.replay_size ?? 50000} step={1000} min={100} onChange={(value) => patch("rl", { ...rl, replay_size: value })} />
            <NumberField label="Target update (steps)" value={rl.target_update ?? 250} step={10} min={1} onChange={(value) => patch("rl", { ...rl, target_update: value })} />
            <NumberField label="Epsilon start" value={rl.epsilon_start ?? 1} step={0.05} min={0} max={1} onChange={(value) => patch("rl", { ...rl, epsilon_start: value })} />
            <NumberField label="Epsilon end" value={rl.epsilon_end ?? 0.05} step={0.01} min={0} max={1} onChange={(value) => patch("rl", { ...rl, epsilon_end: value })} />
            <NumberField label="Epsilon decay" value={rl.epsilon_decay ?? 0.97} step={0.01} min={0} max={1} onChange={(value) => patch("rl", { ...rl, epsilon_decay: value })} />
          </div>
        </Panel>
      </div>
    </>
  );
}
