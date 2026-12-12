export type Direction = "north" | "south" | "east" | "west";
export type LightColor = "green" | "yellow" | "red";
export type ControlMode = "fixed" | "rl";
export type Density = "low" | "medium" | "high";

export interface SignalState {
  phase: string;
  stage: string;
  remaining: number;
  green_elapsed: number;
  lights: Record<Direction, LightColor>;
  index: number;
  strategy: string;
  state_string?: string;
}

export interface Metrics {
  vehicle_count: number;
  avg_waiting_time: number;
  avg_queue_length: number;
  throughput: number;
  total_departed: number;
  avg_speed: number;
  co2_emissions: number;
  congestion_level: string;
  congestion_score: number;
  arrived_total: number;
}

export interface AgentInfo {
  status: string;
  model_loaded: boolean;
  episodes_trained: number;
  avg_reward: number | null;
  epsilon?: number;
  switches?: number;
}

export interface Vehicle {
  id: string;
  x: number;
  y: number;
  a: number;
  v: number;
  lane: string;
  edge: string;
}

export interface SimEvent {
  time: string;
  sim_time?: number;
  message: string;
  level: string;
}

export interface HistoryPoint {
  t: number;
  vehicles: number;
  waiting: number;
  queue: number;
  throughput: number;
  congestion: number;
  speed: number;
  co2: number;
}

export interface SimulationState {
  running: boolean;
  paused: boolean;
  status: string;
  mode: ControlMode;
  density: Density;
  custom_demand: Record<Direction, number> | null;
  sim_time: number;
  wall_elapsed: number;
  step_count: number;
  error: string | null;
  sumo_available: boolean;
  experiment_id: number | null;
  experiment_elapsed: number;
  metrics: Metrics;
  signal: SignalState;
  queues: Record<Direction, number>;
  approach_vehicles: Record<Direction, number>;
  vehicles: Vehicle[];
  agent: AgentInfo;
  events: SimEvent[];
  last_sample: HistoryPoint | null;
  history_length: number;
  history?: HistoryPoint[];
}

export interface TrainingPoint {
  episode: number;
  reward: number;
  avg_reward: number;
  epsilon: number;
  loss: number;
  avg_queue: number;
  avg_waiting: number;
  steps: number;
}

export interface TrainingState {
  status: string;
  run_id: string | null;
  current_episode: number;
  total_episodes: number;
  total_steps: number;
  epsilon: number;
  episode_reward: number;
  avg_reward: number;
  best_reward: number | null;
  loss: number;
  avg_queue: number;
  avg_waiting: number;
  config: Record<string, unknown>;
  error: string | null;
  elapsed_seconds: number;
  history: TrainingPoint[];
  model_loaded: boolean;
  model_info: Record<string, unknown>;
}

export interface Experiment {
  id: number;
  name: string;
  created_at: string;
  completed_at: string | null;
  density: Density;
  control_mode: ControlMode;
  status: string;
  total_vehicles: number;
  avg_waiting_time: number;
  avg_queue_length: number;
  avg_travel_time: number | null;
  throughput: number;
  co2_emissions: number;
  avg_speed: number;
  congestion_level: string;
  duration_seconds: number;
  demand: Record<string, number>;
  notes: string;
}

export interface ModeStats {
  experiments: number;
  avg_waiting_time: number | null;
  avg_queue_length: number | null;
  avg_travel_time: number | null;
  throughput: number | null;
  co2_emissions: number | null;
  avg_speed: number | null;
}

export interface AnalyticsSummary {
  fixed: ModeStats;
  rl: ModeStats;
  improvement: Record<string, number | null> | null;
  compared: boolean;
  note: string;
  recent_experiments: Experiment[];
  training_rewards: { episode: number; reward: number; avg_reward: number; epsilon: number; t: string }[];
}

export interface Health {
  backend: string;
  database: string;
  sumo_available: boolean;
  sumo_binary: string | null;
  sumo_home: string;
  sumo_version: string | null;
  traci_available: boolean;
  websocket_clients: number;
  server_time: string;
}

export interface ModelCheckpoint {
  id: number;
  name: string;
  filename: string;
  episodes_trained: number;
  total_steps: number;
  avg_reward: number;
  is_best: boolean;
  created_at: string;
  exists: boolean;
}

export interface AppSettings {
  density: Density;
  custom_demand: Record<Direction, number> | null;
  safety: {
    min_green: number;
    max_green: number;
    yellow_time: number;
    all_red_time: number;
    decision_interval: number;
  };
  reward: { queue_weight: number; wait_weight: number; switch_penalty: number };
  congestion: { moderate: number; high: number; severe: number };
  rl: {
    gamma: number;
    learning_rate: number;
    batch_size: number;
    replay_size: number;
    target_update: number;
    epsilon_start: number;
    epsilon_end: number;
    epsilon_decay: number;
  };
}
