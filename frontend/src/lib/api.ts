import type {
  AnalyticsSummary,
  AppSettings,
  ControlMode,
  Density,
  Experiment,
  Health,
  ModelCheckpoint,
  SimulationState,
  TrainingPoint,
  TrainingState,
} from "../types";

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const response = await fetch(path, {
    headers: { "Content-Type": "application/json" },
    ...init,
  });
  if (!response.ok) {
    let message = `Request failed (${response.status})`;
    try {
      const body = await response.json();
      if (typeof body.detail === "string") message = body.detail;
    } catch {
      /* keep the generic message */
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export const api = {
  health: () => request<Health>("/api/health"),
  getState: () => request<SimulationState>("/api/simulation/state"),
  startSimulation: (payload: {
    density: Density;
    custom_demand?: Record<string, number> | null;
    seed?: number;
    mode?: ControlMode;
  }) =>
    request<{ ok: boolean; state: SimulationState }>("/api/simulation/start", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  pauseSimulation: () => request<{ ok: boolean; state: SimulationState }>("/api/simulation/pause", { method: "POST" }),
  resumeSimulation: () => request<{ ok: boolean; state: SimulationState }>("/api/simulation/resume", { method: "POST" }),
  resetSimulation: () => request<{ ok: boolean; state: SimulationState }>("/api/simulation/reset", { method: "POST" }),
  stopSimulation: () => request<{ ok: boolean; state: SimulationState }>("/api/simulation/stop", { method: "POST" }),
  setMode: (mode: ControlMode) =>
    request<{ ok: boolean; state: SimulationState }>("/api/simulation/mode", {
      method: "PUT",
      body: JSON.stringify({ mode }),
    }),

  trainingStatus: () => request<TrainingState>("/api/training/status"),
  startTraining: (payload: { episodes: number; steps_per_episode: number; density: Density; seed: number; learning_rate?: number }) =>
    request<{ ok: boolean; training: TrainingState }>("/api/training/start", {
      method: "POST",
      body: JSON.stringify(payload),
    }),
  pauseTraining: () => request<{ ok: boolean; training: TrainingState }>("/api/training/pause", { method: "POST" }),
  resumeTraining: () => request<{ ok: boolean; training: TrainingState }>("/api/training/resume", { method: "POST" }),
  stopTraining: () => request<{ ok: boolean; training: TrainingState }>("/api/training/stop", { method: "POST" }),
  saveModel: () => request<{ ok: boolean; checkpoint: unknown }>("/api/training/save", { method: "POST" }),
  loadModel: (checkpoint_id?: number) =>
    request<{ ok: boolean; checkpoint: unknown }>("/api/training/load", {
      method: "POST",
      body: JSON.stringify({ checkpoint_id: checkpoint_id ?? null }),
    }),
  models: () => request<{ models: ModelCheckpoint[]; active_model_exists: boolean; training: TrainingState }>("/api/models"),
  trainingEpisodes: () => request<{ episodes: TrainingPoint[] }>("/api/training/episodes"),

  experiments: (limit = 200) => request<{ experiments: Experiment[] }>(`/api/experiments?limit=${limit}`),
  experiment: (id: number) => request<{ experiment: Experiment }>(`/api/experiments/${id}`),
  deleteExperiment: (id: number) => request<{ ok: boolean }>(`/api/experiments/${id}`, { method: "DELETE" }),
  analytics: () => request<AnalyticsSummary>("/api/analytics/summary"),

  settings: () => request<{ settings: AppSettings }>("/api/settings"),
  updateSettings: (data: Record<string, unknown>) =>
    request<{ settings: AppSettings }>("/api/settings", { method: "PUT", body: JSON.stringify({ data }) }),
  resetSettings: () => request<{ settings: AppSettings }>("/api/settings/reset", { method: "POST" }),
};

export const reportUrl = (format: "json" | "csv") => `/api/analytics/report?format=${format}`;
