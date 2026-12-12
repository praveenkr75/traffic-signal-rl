"""Smoke test: real SUMO connection, state extraction, safe signal transitions."""
from __future__ import annotations

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1]))

from app.core.settings_store import DEFAULT_SETTINGS  # noqa: E402
from app.simulation.env import TrafficEnv  # noqa: E402


def main() -> int:
    env = TrafficEnv(density="medium", seed=11, settings=DEFAULT_SETTINGS)
    try:
        state = env.reset()
        assert len(state) == 6, state
        phases = []
        for step in range(60):
            action = 1 if step % 4 == 0 else 2
            next_state, reward, done, info = env.step(action)
            assert len(next_state) == 6
            phases.append((info["phase"], info["stage"]))
            if step % 10 == 0:
                print(
                    f"step={step:02d} sim={info['sim_time']:.0f}s phase={info['phase']} "
                    f"stage={info['stage']} queue={info['queue']:.0f} wait={info['avg_waiting']:.1f}s "
                    f"reward={reward:.1f}"
                )
        env.close()
        assert any(stage == "yellow" for _, stage in phases) or any(stage == "allred" for _, stage in phases), (
            "Expected a yellow or all-red clearance during switching"
        )
        print("SMOKE TEST PASSED")
        return 0
    finally:
        env.close()


if __name__ == "__main__":
    raise SystemExit(main())
