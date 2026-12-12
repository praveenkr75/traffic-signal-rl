import { useEffect, useMemo, useState } from "react";
import {
  BrainCircuit,
  Download,
  Pause,
  Play,
  Save,
  Square,
  Target,
  TrendingUp,
  Upload,
  Zap,
} from "lucide-react";
import { CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { PageHeader } from "../components/Layout";
import { ChartTooltip, RewardCurve } from "../components/charts";
import { Badge, Button, EmptyState, Panel, ProgressBar, Segmented, StatCard } from "../components/ui";
import { useApp } from "../context/AppContext";
import { api } from "../lib/api";
import { formatNumber, titleCase } from "../lib/format";
import type { ModelCheckpoint } from "../types";

export default function Training() {
  const { training, startTraining, pauseTraining, resumeTraining, stopTraining, saveModel, loadModel } = useApp();
  const [episodes, setEpisodes] = useState(20);
  const [steps, setSteps] = useState(120);
  const [learningRate, setLearningRate] = useState(0.001);
  const [models, setModels] = useState<ModelCheckpoint[]>([]);
  const [modelsLoading, setModelsLoading] = useState(false);

  const status = training?.status ?? "idle";
  const busy = status === "running" || status === "paused" || status === "stopping";

  const refreshModels = async () => {
    setModelsLoading(true);
    try {
      const response = await api.models();
      setModels(response.models);
    } catch {
      /* the list is optional */
    } finally {
      setModelsLoading(false);
    }
  };

  useEffect(() => {
    void refreshModels();
  }, []);

  useEffect(() => {
    if (!busy) void refreshModels();
  }, [busy]);

  const history = training?.history ?? [];
  const lossData = useMemo(() => history.map((point) => ({ episode: point.episode, loss: point.loss })), [history]);
  const progress = training && training.total_episodes > 0 ? (training.current_episode / training.total_episodes) * 100 : 0;

  return (
    <>
      <PageHeader
        eyebrow="Reinforcement learning"
        title="DQN training"
        description="Training runs its own SUMO process. Each episode resets the network, the agent acts every decision interval and stores transitions in the replay buffer."
        actions={
          <Badge tone={status === "running" ? "emerald" : status === "paused" ? "amber" : status === "error" ? "rose" : "slate"} dot>
            {titleCase(status)}
          </Badge>
        }
      />

      {training?.error && (
        <div className="mb-4 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">{training.error}</div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard
          label="Episode"
          value={`${formatNumber(training?.current_episode ?? 0, 0)}/${formatNumber(training?.total_episodes ?? 0, 0)}`}
          icon={Target}
          hint={`${formatNumber(training?.total_steps ?? 0, 0)} steps taken`}
          footer={<ProgressBar value={progress} tone="cyan" />}
        />
        <StatCard
          label="Average reward"
          value={formatNumber(training?.avg_reward ?? 0, 1)}
          icon={TrendingUp}
          tone={(training?.avg_reward ?? 0) > -50 ? "emerald" : "amber"}
          hint={training?.best_reward !== null && training?.best_reward !== undefined ? `Best: ${formatNumber(training.best_reward, 1)}` : "No episodes finished yet"}
        />
        <StatCard
          label="Epsilon"
          value={formatNumber(training?.epsilon ?? 1, 3)}
          icon={Zap}
          tone="violet"
          hint="Probability of a random action"
          footer={<ProgressBar value={(training?.epsilon ?? 1) * 100} tone="violet" />}
        />
        <StatCard
          label="Loss"
          value={formatNumber(training?.loss ?? 0, 4)}
          icon={BrainCircuit}
          hint={`Elapsed ${formatNumber(training?.elapsed_seconds ?? 0, 0)} s`}
        />
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)]">
        <Panel title="Training run" subtitle="A run needs a live SUMO binary. Change the parameters and press Start.">
          <div className="space-y-3">
            <div>
              <label className="field-label mb-1.5 block" htmlFor="episodes">
                Episodes
              </label>
              <input
                id="episodes"
                type="number"
                min={1}
                max={2000}
                className="input"
                value={episodes}
                disabled={busy}
                onChange={(event) => setEpisodes(Math.max(1, Number(event.target.value) || 1))}
              />
            </div>
            <div>
              <label className="field-label mb-1.5 block" htmlFor="steps">
                Decision steps per episode
              </label>
              <input
                id="steps"
                type="number"
                min={10}
                max={2000}
                className="input"
                value={steps}
                disabled={busy}
                onChange={(event) => setSteps(Math.max(10, Number(event.target.value) || 10))}
              />
            </div>
            <div>
              <label className="field-label mb-1.5 block" htmlFor="lr">
                Learning rate
              </label>
              <input
                id="lr"
                type="number"
                step="0.0001"
                min={0.00001}
                max={0.1}
                className="input"
                value={learningRate}
                disabled={busy}
                onChange={(event) => setLearningRate(Number(event.target.value) || 0.001)}
              />
            </div>
            <div className="rounded-lg border border-white/5 bg-night-950/60 px-3 py-2 text-[11px] leading-relaxed text-slate-500">
              Each decision step advances the simulation by {formatNumber(5, 0)} s. The density profile comes from Settings.
            </div>
            <div className="grid grid-cols-2 gap-2">
              {!busy ? (
                <Button
                  variant="primary"
                  icon={Play}
                  className="col-span-2"
                  onClick={() =>
                    void startTraining({
                      episodes,
                      steps_per_episode: steps,
                      density: "medium",
                      seed: 42,
                      learning_rate: learningRate,
                    })
                  }
                >
                  Start training
                </Button>
              ) : (
                <>
                  {status === "paused" ? (
                    <Button icon={Play} onClick={() => void resumeTraining()}>
                      Resume
                    </Button>
                  ) : (
                    <Button icon={Pause} onClick={() => void pauseTraining()}>
                      Pause
                    </Button>
                  )}
                  <Button variant="danger" icon={Square} onClick={() => void stopTraining()}>
                    Stop
                  </Button>
                </>
              )}
              <Button icon={Save} disabled={!training || busy || training.total_steps === 0} onClick={() => void saveModel()}>
                Save checkpoint
              </Button>
              <Button
                icon={Upload}
                disabled={!models.some((model) => model.exists)}
                onClick={() => void loadModel()}
              >
                Load active model
              </Button>
            </div>
          </div>

          <div className="mt-4 space-y-2 border-t border-white/5 pt-3 text-[11px]">
            <div className="flex justify-between">
              <span className="text-slate-500">Model loaded</span>
              <Badge tone={training?.model_loaded ? "emerald" : "slate"}>{training?.model_loaded ? "yes" : "no"}</Badge>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Episodes in model</span>
              <span className="font-mono text-slate-200">{formatNumber(Number(training?.model_info?.episodes_trained ?? 0), 0)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Avg queue (episode)</span>
              <span className="font-mono text-slate-200">{formatNumber(training?.avg_queue ?? 0, 2)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-slate-500">Avg waiting (episode)</span>
              <span className="font-mono text-slate-200">{formatNumber(training?.avg_waiting ?? 0, 1)} s</span>
            </div>
          </div>
        </Panel>

        <div className="flex flex-col gap-4">
          <Panel title="Reward convergence" subtitle="Episode reward and its moving average.">
            <RewardCurve data={history} />
          </Panel>
          <Panel title="Loss" subtitle="Mean squared TD error recorded during learning.">
            {lossData.length < 2 ? (
              <EmptyState icon={BrainCircuit} title="No loss samples" description="Loss appears after the replay buffer holds enough transitions for a gradient update." />
            ) : (
              <ResponsiveContainer width="100%" height={200}>
                <LineChart data={lossData} margin={{ top: 8, right: 8, left: -18, bottom: 0 }}>
                  <CartesianGrid stroke="rgba(148,163,184,0.08)" vertical={false} />
                  <XAxis dataKey="episode" stroke="#334155" tick={{ fill: "#64748b", fontSize: 11 }} tickLine={false} axisLine={false} />
                  <YAxis stroke="#334155" tick={{ fill: "#64748b", fontSize: 11 }} tickLine={false} axisLine={false} width={48} />
                  <Tooltip content={<ChartTooltip labelFormatter={(value) => `Episode ${value}`} />} />
                  <Line type="monotone" dataKey="loss" name="Loss" stroke="#fbbf24" strokeWidth={1.6} dot={false} isAnimationActive={false} />
                </LineChart>
              </ResponsiveContainer>
            )}
          </Panel>
        </div>
      </div>

      <div className="mt-4 grid gap-4 xl:grid-cols-[minmax(0,1.4fr)_minmax(0,1fr)]">
        <Panel title="Saved checkpoints" subtitle="Files are stored in backend/models." actions={<Button size="sm" icon={Download} onClick={() => void refreshModels()}>Refresh</Button>} bodyClassName="px-0 pb-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] border-collapse">
              <thead>
                <tr>
                  <th className="table-head px-4 py-2">Name</th>
                  <th className="table-head px-4 py-2">Episodes</th>
                  <th className="table-head px-4 py-2">Avg reward</th>
                  <th className="table-head px-4 py-2">State</th>
                  <th className="table-head px-4 py-2 text-right">Action</th>
                </tr>
              </thead>
              <tbody>
                {models.length === 0 && (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-xs text-slate-500">
                      {modelsLoading ? "Loading checkpoints…" : "No checkpoints yet. Train the agent and save a model."}
                    </td>
                  </tr>
                )}
                {models.map((model) => (
                  <tr key={model.id} className="transition-colors hover:bg-white/[0.02]">
                    <td className="table-cell">
                      <p className="text-xs text-slate-200">{model.name}</p>
                      <p className="font-mono text-[10px] text-slate-600">{model.filename}</p>
                    </td>
                    <td className="table-cell font-mono text-[11px]">{formatNumber(model.episodes_trained, 0)}</td>
                    <td className="table-cell font-mono text-[11px]">{formatNumber(model.avg_reward, 1)}</td>
                    <td className="table-cell">
                      {model.is_best ? <Badge tone="emerald">best</Badge> : model.exists ? <Badge tone="slate">saved</Badge> : <Badge tone="rose">missing file</Badge>}
                    </td>
                    <td className="table-cell text-right">
                      <Button size="sm" disabled={!model.exists} onClick={() => void loadModel(model.id)}>
                        Load
                      </Button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel title="Episode log" subtitle="Recorded in SQLite after each episode.">
          <div className="max-h-[320px] overflow-y-auto">
            {history.length === 0 && <p className="text-xs text-slate-500">No episodes in this run yet.</p>}
            {[...history].reverse().map((point) => (
              <div key={point.episode} className="flex items-center justify-between border-b border-white/5 py-1.5 text-[11px] last:border-0">
                <span className="font-mono text-slate-500">Ep {point.episode}</span>
                <span className="font-mono text-slate-300">R {formatNumber(point.reward, 1)}</span>
                <span className="font-mono text-slate-500">ε {formatNumber(point.epsilon, 3)}</span>
                <span className="font-mono text-slate-500">q {formatNumber(point.avg_queue, 1)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </div>

      <div className="mt-4">
        <Panel title="Hyperparameters" subtitle="Stored in the runtime settings and used by the agent.">
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            {Object.entries(training?.config ?? {}).map(([key, value]) => (
              <div key={key} className="rounded-lg border border-white/5 bg-night-900/60 px-3 py-2">
                <p className="text-[10px] uppercase tracking-wider text-slate-500">{titleCase(key)}</p>
                <p className="mt-0.5 font-mono text-[11px] text-slate-200">{typeof value === "number" ? formatNumber(value, 4) : String(value)}</p>
              </div>
            ))}
            {Object.keys(training?.config ?? {}).length === 0 && (
              <p className="text-xs text-slate-500">The backend has not reported a configuration yet.</p>
            )}
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2 text-[11px] text-slate-500">
            <Segmented options={[{ value: "dqn", label: "DQN · replay buffer 50k · target network" }]} value="dqn" onChange={() => undefined} />
          </div>
        </Panel>
      </div>
    </>
  );
}
