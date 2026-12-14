from __future__ import annotations

import copy
import random
from collections import deque
from pathlib import Path
from typing import Any

import torch
import torch.nn as nn
import torch.optim as optim

# One thread keeps the memory use low on small hosts (for example a 512 MB plan).
torch.set_num_threads(1)

STATE_DIM = 6
ACTION_DIM = 3


class QNetwork(nn.Module):
    def __init__(self, state_dim: int = STATE_DIM, action_dim: int = ACTION_DIM) -> None:
        super().__init__()
        self.net = nn.Sequential(
            nn.Linear(state_dim, 128),
            nn.ReLU(),
            nn.Linear(128, 128),
            nn.ReLU(),
            nn.Linear(128, action_dim),
        )

    def forward(self, x: torch.Tensor) -> torch.Tensor:
        return self.net(x)


class ReplayBuffer:
    def __init__(self, capacity: int = 50000) -> None:
        self.buffer: deque[tuple] = deque(maxlen=capacity)

    def push(self, state, action, reward, next_state, done) -> None:
        self.buffer.append((state, action, reward, next_state, done))

    def sample(self, batch_size: int) -> list[tuple]:
        return random.sample(self.buffer, min(batch_size, len(self.buffer)))

    def __len__(self) -> int:
        return len(self.buffer)


class DQNAgent:
    """Deep Q-Network with experience replay and a target network."""

    def __init__(self, config: dict[str, Any] | None = None) -> None:
        config = config or {}
        self.gamma = float(config.get("gamma", 0.95))
        self.learning_rate = float(config.get("learning_rate", 0.001))
        self.batch_size = int(config.get("batch_size", 64))
        self.target_update = int(config.get("target_update", 250))
        self.epsilon = float(config.get("epsilon_start", 1.0))
        self.epsilon_end = float(config.get("epsilon_end", 0.05))
        self.epsilon_decay = float(config.get("epsilon_decay", 0.97))
        self.device = torch.device("cuda" if torch.cuda.is_available() else "cpu")

        self.online = QNetwork().to(self.device)
        self.target = copy.deepcopy(self.online).to(self.device)
        self.target.eval()
        self.optimizer = optim.Adam(self.online.parameters(), lr=self.learning_rate)
        self.loss_fn = nn.SmoothL1Loss()
        self.replay = ReplayBuffer(int(config.get("replay_size", 50000)))
        self.train_steps = 0
        self.last_loss = 0.0
        self.episodes_trained = 0

    def act(self, state: list[float], explore: bool = True) -> int:
        if explore and random.random() < self.epsilon:
            return random.randrange(ACTION_DIM)
        with torch.no_grad():
            tensor = torch.tensor(state, dtype=torch.float32, device=self.device).unsqueeze(0)
            return int(torch.argmax(self.online(tensor), dim=1).item())

    def remember(self, state, action, reward, next_state, done) -> None:
        self.replay.push(state, action, reward, next_state, done)

    def train_step(self) -> float:
        if len(self.replay) < self.batch_size:
            return 0.0
        batch = self.replay.sample(self.batch_size)
        states, actions, rewards, next_states, dones = zip(*batch)

        states_t = torch.tensor(states, dtype=torch.float32, device=self.device)
        actions_t = torch.tensor(actions, dtype=torch.int64, device=self.device).unsqueeze(1)
        rewards_t = torch.tensor(rewards, dtype=torch.float32, device=self.device).unsqueeze(1)
        next_t = torch.tensor(next_states, dtype=torch.float32, device=self.device)
        dones_t = torch.tensor(dones, dtype=torch.float32, device=self.device).unsqueeze(1)

        current_q = self.online(states_t).gather(1, actions_t)
        with torch.no_grad():
            max_next_q = self.target(next_t).max(dim=1, keepdim=True)[0]
            target_q = rewards_t + self.gamma * max_next_q * (1.0 - dones_t)

        loss = self.loss_fn(current_q, target_q)
        self.optimizer.zero_grad()
        loss.backward()
        nn.utils.clip_grad_norm_(self.online.parameters(), 5.0)
        self.optimizer.step()

        self.train_steps += 1
        self.last_loss = float(loss.item())
        if self.train_steps % self.target_update == 0:
            self.target.load_state_dict(self.online.state_dict())
        return self.last_loss

    def decay_epsilon(self) -> None:
        self.epsilon = max(self.epsilon_end, self.epsilon * self.epsilon_decay)

    def config_snapshot(self) -> dict[str, Any]:
        return {
            "gamma": self.gamma,
            "learning_rate": self.learning_rate,
            "batch_size": self.batch_size,
            "target_update": self.target_update,
            "epsilon": self.epsilon,
            "epsilon_end": self.epsilon_end,
            "epsilon_decay": self.epsilon_decay,
        }

    def save(self, path: Path, metadata: dict[str, Any] | None = None) -> None:
        path.parent.mkdir(parents=True, exist_ok=True)
        torch.save(
            {
                "state_dict": self.online.state_dict(),
                "config": self.config_snapshot(),
                "train_steps": self.train_steps,
                "episodes_trained": self.episodes_trained,
                "metadata": metadata or {},
            },
            path,
        )

    def load(self, path: Path) -> dict[str, Any]:
        checkpoint = torch.load(path, map_location=self.device, weights_only=False)
        self.online.load_state_dict(checkpoint["state_dict"])
        self.target.load_state_dict(checkpoint["state_dict"])
        self.train_steps = int(checkpoint.get("train_steps", 0))
        self.episodes_trained = int(checkpoint.get("episodes_trained", 0))
        config = checkpoint.get("config", {})
        self.epsilon = float(config.get("epsilon", self.epsilon_end))
        return {"episodes_trained": self.episodes_trained, "train_steps": self.train_steps, **checkpoint.get("metadata", {})}
