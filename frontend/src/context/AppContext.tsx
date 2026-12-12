import { createContext, useCallback, useContext, useEffect, useRef, useState, type ReactNode } from "react";
import { api } from "../lib/api";
import type {
  AppSettings,
  ControlMode,
  Density,
  Health,
  HistoryPoint,
  SimEvent,
  SimulationState,
  TrainingState,
} from "../types";

interface Toast {
  message: string;
  kind: "error" | "success" | "info";
}

interface AppContextValue {
  state: SimulationState | null;
  training: TrainingState | null;
  settings: AppSettings | null;
  health: Health | null;
  history: HistoryPoint[];
  events: SimEvent[];
  connected: boolean;
  toast: Toast | null;
  notify: (message: string, kind?: Toast["kind"]) => void;
  refreshHealth: () => Promise<void>;
  refreshSettings: () => Promise<void>;
  startSimulation: (density: Density, custom?: Record<string, number> | null, mode?: ControlMode) => Promise<boolean>;
  pauseSimulation: () => Promise<void>;
  resumeSimulation: () => Promise<void>;
  resetSimulation: () => Promise<void>;
  stopSimulation: () => Promise<void>;
  setMode: (mode: ControlMode) => Promise<void>;
  startTraining: (payload: {
    episodes: number;
    steps_per_episode: number;
    density: Density;
    seed: number;
    learning_rate?: number;
  }) => Promise<boolean>;
  pauseTraining: () => Promise<void>;
  resumeTraining: () => Promise<void>;
  stopTraining: () => Promise<void>;
  saveModel: () => Promise<void>;
  loadModel: (id?: number) => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<SimulationState | null>(null);
  const [training, setTraining] = useState<TrainingState | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [health, setHealth] = useState<Health | null>(null);
  const [history, setHistory] = useState<HistoryPoint[]>([]);
  const [events, setEvents] = useState<SimEvent[]>([]);
  const [connected, setConnected] = useState(false);
  const [toast, setToast] = useState<Toast | null>(null);
  const lastSampleTime = useRef<number>(-1);
  const toastTimer = useRef<number | undefined>(undefined);

  const notify = useCallback((message: string, kind: Toast["kind"] = "error") => {
    setToast({ message, kind });
    window.clearTimeout(toastTimer.current);
    toastTimer.current = window.setTimeout(() => setToast(null), 4500);
  }, []);

  const refreshHealth = useCallback(async () => {
    try {
      setHealth(await api.health());
    } catch {
      setHealth(null);
    }
  }, []);

  const refreshSettings = useCallback(async () => {
    try {
      const response = await api.settings();
      setSettings(response.settings);
    } catch {
      /* settings are optional for display */
    }
  }, []);

  const seedHistory = useCallback((incoming: SimulationState) => {
    if (incoming.history && incoming.history.length > 0) {
      setHistory(incoming.history.slice(-300));
      lastSampleTime.current = incoming.history[incoming.history.length - 1].t;
    } else if (incoming.last_sample) {
      setHistory([incoming.last_sample]);
      lastSampleTime.current = incoming.last_sample.t;
    } else {
      setHistory([]);
      lastSampleTime.current = -1;
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        const initial = await api.getState();
        setState(initial);
        seedHistory(initial);
        setEvents([...(initial.events ?? [])].reverse());
      } catch {
        /* backend may still be starting */
      }
      try {
        setTraining(await api.trainingStatus());
      } catch {
        /* ignore */
      }
      void refreshHealth();
      void refreshSettings();
    })();
  }, [seedHistory, refreshHealth, refreshSettings]);

  useEffect(() => {
    let socket: WebSocket | null = null;
    let reconnectTimer: number | undefined;
    let closed = false;

    const connect = () => {
      if (closed) return;
      const protocol = window.location.protocol === "https:" ? "wss" : "ws";
      socket = new WebSocket(`${protocol}://${window.location.host}/ws`);
      socket.onopen = () => setConnected(true);
      socket.onclose = () => {
        setConnected(false);
        if (!closed) reconnectTimer = window.setTimeout(connect, 2500);
      };
      socket.onerror = () => socket?.close();
      socket.onmessage = (event) => {
        try {
          const message = JSON.parse(event.data) as { type: string; data: unknown };
          if (message.type === "state") {
            const next = message.data as SimulationState;
            setState(next);
            if (next.step_count === 0) {
              setHistory([]);
              lastSampleTime.current = -1;
            }
            const sample = next.last_sample;
            if (sample && sample.t > lastSampleTime.current) {
              lastSampleTime.current = sample.t;
              setHistory((previous) => [...previous, sample].slice(-300));
            }
          } else if (message.type === "training") {
            setTraining(message.data as TrainingState);
          } else if (message.type === "event") {
            const item = message.data as SimEvent;
            setEvents((previous) => [item, ...previous].slice(0, 50));
          } else if (message.type === "experiment_saved") {
            notify("Experiment saved to the database.", "success");
          }
        } catch {
          /* ignore malformed frames */
        }
      };
    };

    connect();
    return () => {
      closed = true;
      window.clearTimeout(reconnectTimer);
      socket?.close();
    };
  }, [notify]);

  const run = useCallback(
    async (action: () => Promise<unknown>, successMessage?: string): Promise<boolean> => {
      try {
        await action();
        if (successMessage) notify(successMessage, "success");
        return true;
      } catch (error) {
        notify(error instanceof Error ? error.message : "The request failed.");
        return false;
      }
    },
    [notify],
  );

  const startSimulation = useCallback(
    async (density: Density, custom?: Record<string, number> | null, mode?: ControlMode) => {
      const ok = await run(async () => {
        const response = await api.startSimulation({ density, custom_demand: custom ?? null, seed: 42, mode });
        setState(response.state);
        seedHistory(response.state);
      }, "Simulation started.");
      return ok;
    },
    [run, seedHistory],
  );

  const pauseSimulation = useCallback(async () => {
    await run(async () => setState((await api.pauseSimulation()).state));
  }, [run]);

  const resumeSimulation = useCallback(async () => {
    await run(async () => setState((await api.resumeSimulation()).state));
  }, [run]);

  const resetSimulation = useCallback(async () => {
    await run(async () => {
      const response = await api.resetSimulation();
      setState(response.state);
      setHistory([]);
      lastSampleTime.current = -1;
    }, "Simulation reset. A new experiment session started.");
  }, [run]);

  const stopSimulation = useCallback(async () => {
    await run(async () => {
      const response = await api.stopSimulation();
      setState(response.state);
    }, "Simulation stopped and experiment saved.");
  }, [run]);

  const setMode = useCallback(
    async (mode: ControlMode) => {
      await run(async () => {
        const response = await api.setMode(mode);
        setState(response.state);
      }, `Control mode set to ${mode === "rl" ? "reinforcement learning" : "fixed-time"}.`);
    },
    [run],
  );

  const startTraining = useCallback(
    async (payload: {
      episodes: number;
      steps_per_episode: number;
      density: Density;
      seed: number;
      learning_rate?: number;
    }) => {
      return run(async () => {
        const response = await api.startTraining(payload);
        setTraining(response.training);
      }, "Training started against SUMO.");
    },
    [run],
  );

  const pauseTraining = useCallback(async () => {
    await run(async () => setTraining((await api.pauseTraining()).training));
  }, [run]);

  const resumeTraining = useCallback(async () => {
    await run(async () => setTraining((await api.resumeTraining()).training));
  }, [run]);

  const stopTraining = useCallback(async () => {
    await run(async () => setTraining((await api.stopTraining()).training), "Stopping training. A checkpoint will be saved.");
  }, [run]);

  const saveModel = useCallback(async () => {
    await run(async () => {
      await api.saveModel();
      setTraining(await api.trainingStatus());
    }, "Model checkpoint saved.");
  }, [run]);

  const loadModel = useCallback(
    async (id?: number) => {
      await run(async () => {
        await api.loadModel(id);
        setTraining(await api.trainingStatus());
        setState(await api.getState());
      }, "Trained model loaded into the live controller.");
    },
    [run],
  );

  return (
    <AppContext.Provider
      value={{
        state,
        training,
        settings,
        health,
        history,
        events,
        connected,
        toast,
        notify,
        refreshHealth,
        refreshSettings,
        startSimulation,
        pauseSimulation,
        resumeSimulation,
        resetSimulation,
        stopSimulation,
        setMode,
        startTraining,
        pauseTraining,
        resumeTraining,
        stopTraining,
        saveModel,
        loadModel,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error("useApp must be used inside AppProvider");
  return context;
}
