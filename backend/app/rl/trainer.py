from __future__ import annotations

import json
import shutil
import threading
import time
from datetime import datetime
from pathlib import Path
from typing import Any, Callable

from app.core.config import MODEL_DIR, MODEL_FILE, SUMO_BINARY
from app.db.models import ModelCheckpoint, TrainingEpisode
from app.rl.dqn import DQNAgent
from app.simulation.env import TrafficEnv


class TrainingManager:
    """Runs real DQN training against SUMO in a background thread."""

    def __init__(self, settings_store, broadcaster, session_factory) -> None:
        self.settings_store = settings_store
        self.broadcaster = broadcaster
        self.session_factory = session_factory
        self.lock = threading.RLock()
        self.status = "idle"
        self.thread: threading.Thread | None = None
        self.stop_event = threading.Event()
        self.pause_event = threading.Event()
        self.agent = DQNAgent(self.settings_store.get().get("rl"))
        self.run_id: str | None = None
        self.config: dict[str, Any] = {}
        self.current_episode = 0
        self.total_episodes = 0
        self.total_steps = 0
        self.episode_reward = 0.0
        self.avg_reward = 0.0
        self.best_reward = float("-inf")
        self.epsilon = self.agent.epsilon
        self.loss = 0.0
        self.avg_queue = 0.0
        self.avg_waiting = 0.0
        self.started_at: float | None = None
        self.error: str | None = None
        self.episode_history: list[dict[str, Any]] = []
        self.model_loaded = False
        self.model_info: dict[str, Any] = {}

        if MODEL_FILE.exists():
            try:
                self.model_info = self.agent.load(MODEL_FILE)
                self.model_loaded = True
            except Exception:
                self.model_loaded = False

    # ------------------------------------------------------------------ run
    def start(
        self,
        episodes: int = 20,
        steps_per_episode: int = 120,
        density: str = "medium",
        seed: int = 7,
        learning_rate: float | None = None,
    ) -> dict[str, Any]:
        if self.status in {"running", "paused"}:
            raise RuntimeError("Training is already active. Pause or stop it first.")
        if SUMO_BINARY is None:
            raise RuntimeError("SUMO is not installed. Install SUMO and set SUMO_HOME.")

        settings = self.settings_store.get()
        rl_config = settings.get("rl", {})
        self.agent.learning_rate = float(learning_rate or rl_config.get("learning_rate", 0.001))
        for group in self.agent.optimizer.param_groups:
            group["lr"] = self.agent.learning_rate
        self.agent.epsilon = max(self.agent.epsilon, float(rl_config.get("epsilon_end", 0.05)))

        self.stop_event.clear()
        self.pause_event.clear()
        self.status = "running"
        self.error = None
        self.run_id = f"run-{datetime.utcnow().strftime('%Y%m%d-%H%M%S')}"
        self.config = {
            "episodes": episodes,
            "steps_per_episode": steps_per_episode,
            "density": density,
            "seed": seed,
            "learning_rate": self.agent.learning_rate,
        }
        self.current_episode = 0
        self.total_episodes = episodes
        self.total_steps = 0
        self.episode_reward = 0.0
        self.avg_reward = 0.0
        self.avg_queue = 0.0
        self.avg_waiting = 0.0
        self.episode_history = []
        self.started_at = time.time()
        self.thread = threading.Thread(target=self._run, name="dqn-training", daemon=True)
        self.thread.start()
        self._broadcast("Training started")
        return self.snapshot()

    def pause(self) -> dict[str, Any]:
        if self.status == "running":
            self.pause_event.set()
            self.status = "paused"
            self._broadcast("Training paused")
        return self.snapshot()

    def resume(self) -> dict[str, Any]:
        if self.status == "paused":
            self.pause_event.clear()
            self.status = "running"
            self._broadcast("Training resumed")
        return self.snapshot()

    def stop(self) -> dict[str, Any]:
        if self.status in {"running", "paused"}:
            self.stop_event.set()
            self.pause_event.clear()
            self.status = "stopping"
            self._broadcast("Stopping training...")
        return self.snapshot()

    # -------------------------------------------------------------- internal
    def _run(self) -> None:
        env: TrafficEnv | None = None
        try:
            for episode in range(1, self.total_episodes + 1):
                if self.stop_event.is_set():
                    break
                while self.pause_event.is_set() and not self.stop_event.is_set():
                    time.sleep(0.2)
                if self.stop_event.is_set():
                    break

                env = TrafficEnv(
                    density=self.config["density"],
                    seed=int(self.config["seed"]) + episode,
                    settings=self.settings_store.get(),
                )
                state = env.reset()
                episode_reward = 0.0
                losses: list[float] = []
                queue_values: list[float] = []
                wait_values: list[float] = []

                for step in range(1, self.config["steps_per_episode"] + 1):
                    if self.stop_event.is_set():
                        break
                    while self.pause_event.is_set() and not self.stop_event.is_set():
                        time.sleep(0.2)
                    if self.stop_event.is_set():
                        break

                    action = self.agent.act(state, explore=True)
                    next_state, reward, done, info = env.step(action)
                    self.agent.remember(state, action, reward, next_state, done)
                    loss = self.agent.train_step()
                    if loss:
                        losses.append(loss)

                    state = next_state
                    episode_reward += reward
                    queue_values.append(info["queue"])
                    wait_values.append(info["avg_waiting"])
                    with self.lock:
                        self.total_steps += 1
                        self.current_episode = episode
                        self.episode_reward = round(episode_reward, 2)
                        self.epsilon = round(self.agent.epsilon, 4)
                        self.loss = round(loss, 5)
                        self.avg_queue = round(sum(queue_values) / len(queue_values), 2)
                        self.avg_waiting = round(sum(wait_values) / len(wait_values), 2)

                    if self.total_steps % 10 == 0:
                        self._broadcast()

                env.close()
                env = None
                if self.stop_event.is_set():
                    break

                self.agent.decay_epsilon()
                self.agent.episodes_trained += 1
                with self.lock:
                    self.epsilon = round(self.agent.epsilon, 4)
                    self.episode_reward = round(episode_reward, 2)
                    self.avg_reward = round(
                        sum(item["reward"] for item in self.episode_history[-9:] + [{"reward": episode_reward}])
                        / (len(self.episode_history[-9:]) + 1),
                        2,
                    )
                    if self.avg_reward > self.best_reward:
                        self.best_reward = self.avg_reward
                    record = {
                        "episode": episode,
                        "reward": round(episode_reward, 2),
                        "avg_reward": self.avg_reward,
                        "epsilon": self.epsilon,
                        "loss": round(sum(losses) / len(losses), 5) if losses else 0.0,
                        "avg_queue": self.avg_queue,
                        "avg_waiting": self.avg_waiting,
                        "steps": self.total_steps,
                    }
                    self.episode_history.append(record)
                    self.episode_history = self.episode_history[-200:]
                    self._save_episode_db(record)

                if episode % 5 == 0 or episode == self.total_episodes:
                    self.save_checkpoint(f"Episode {episode}", mark_best=False)
                self._broadcast()
                self._log_event(f"Episode {episode} complete · reward {episode_reward:.1f} · ε {self.agent.epsilon:.3f}")

            if self.current_episode > 0:
                self.save_checkpoint("Training run final", mark_best=False)
            with self.lock:
                self.status = "completed" if not self.stop_event.is_set() else "stopped"
            self._broadcast("Training finished")
        except Exception as exc:  # noqa: BLE001
            with self.lock:
                self.status = "error"
                self.error = str(exc)
            self._log_event(f"Training error: {exc}", "error")
        finally:
            if env is not None:
                env.close()

    def _save_episode_db(self, record: dict[str, Any]) -> None:
        try:
            with self.session_factory() as db:
                db.add(
                    TrainingEpisode(
                        run_id=self.run_id or "unknown",
                        episode=record["episode"],
                        steps=record["steps"],
                        epsilon=record["epsilon"],
                        episode_reward=record["reward"],
                        avg_reward=record["avg_reward"],
                        avg_queue=record["avg_queue"],
                        avg_waiting=record["avg_waiting"],
                        loss=record["loss"],
                    )
                )
                db.commit()
        except Exception:
            pass

    def save_checkpoint(self, name: str = "Manual checkpoint", mark_best: bool = False) -> dict[str, Any]:
        if self.current_episode == 0:
            raise RuntimeError("No training episode is available to save.")
        timestamp = datetime.utcnow().strftime("%Y%m%d-%H%M%S")
        filename = f"dqn_ep{self.current_episode}_{timestamp}.pt"
        path = MODEL_DIR / filename
        metadata = {
            "episodes_trained": self.current_episode,
            "total_steps": self.total_steps,
            "avg_reward": self.avg_reward,
            "density": self.config.get("density", "medium"),
            "saved_at": datetime.utcnow().isoformat(),
        }
        self.agent.save(path, metadata)
        shutil.copyfile(path, MODEL_FILE)
        (MODEL_DIR / "dqn_traffic.json").write_text(json.dumps(metadata, indent=2), encoding="utf-8")
        self.model_loaded = True
        self.model_info = metadata

        with self.session_factory() as db:
            row = ModelCheckpoint(
                name=name,
                filename=filename,
                episodes_trained=self.current_episode,
                total_steps=self.total_steps,
                avg_reward=self.avg_reward,
                is_best=mark_best,
            )
            db.add(row)
            db.commit()
            db.refresh(row)
            checkpoint_id = row.id

        self._log_event(f"Model checkpoint saved: {filename}")
        self._broadcast()
        return {"id": checkpoint_id, "name": name, "filename": filename, "avg_reward": self.avg_reward}

    def load_checkpoint(self, checkpoint_id: int | None = None) -> dict[str, Any]:
        if self.status in {"running", "paused"}:
            raise RuntimeError("Stop training before loading a checkpoint.")
        with self.session_factory() as db:
            row = None
            if checkpoint_id is not None:
                row = db.get(ModelCheckpoint, checkpoint_id)
            else:
                row = (
                    db.query(ModelCheckpoint)
                    .order_by(ModelCheckpoint.created_at.desc(), ModelCheckpoint.id.desc())
                    .first()
                )
            if row is None:
                raise RuntimeError("No saved checkpoint exists yet. Train the agent first.")
            source = MODEL_DIR / row.filename
            if not source.exists():
                raise RuntimeError(f"Checkpoint file not found: {row.filename}")
            shutil.copyfile(source, MODEL_FILE)
            info = self.agent.load(MODEL_FILE)
            self.episode_history = []
            self.current_episode = row.episodes_trained
            self.total_steps = row.total_steps
            self.avg_reward = row.avg_reward
            self.epsilon = self.agent.epsilon
            self.model_loaded = True
            self.model_info = info
            result = {"id": row.id, "name": row.name, "filename": row.filename, "info": info}
        self._log_event(f"Loaded model checkpoint #{result['id']}")
        self._broadcast()
        return result

    def load_active_model(self) -> bool:
        if not MODEL_FILE.exists():
            return False
        try:
            info = self.agent.load(MODEL_FILE)
            self.model_loaded = True
            self.model_info = info
            return True
        except Exception:
            return False

    def snapshot(self) -> dict[str, Any]:
        with self.lock:
            return {
                "status": self.status,
                "run_id": self.run_id,
                "current_episode": self.current_episode,
                "total_episodes": self.total_episodes,
                "total_steps": self.total_steps,
                "epsilon": round(self.epsilon, 4),
                "episode_reward": self.episode_reward,
                "avg_reward": self.avg_reward,
                "best_reward": self.best_reward if self.best_reward != float("-inf") else None,
                "loss": self.loss,
                "avg_queue": self.avg_queue,
                "avg_waiting": self.avg_waiting,
                "config": self.config,
                "error": self.error,
                "elapsed_seconds": round(time.time() - self.started_at, 1) if self.started_at and self.status in {"running", "paused", "stopping"} else 0,
                "history": self.episode_history[-100:],
                "model_loaded": self.model_loaded,
                "model_info": self.model_info,
            }

    def _broadcast(self, message: str | None = None) -> None:
        self.broadcaster.broadcast_threadsafe({"type": "training", "data": self.snapshot()})
        if message:
            self.broadcaster.broadcast_threadsafe(
                {"type": "event", "data": {"time": datetime.utcnow().isoformat(), "message": message, "level": "info"}}
            )

    def _log_event(self, message: str, level: str = "info") -> None:
        self.broadcaster.broadcast_threadsafe(
            {
                "type": "event",
                "data": {"time": datetime.utcnow().isoformat(), "message": message, "level": level},
            }
        )
