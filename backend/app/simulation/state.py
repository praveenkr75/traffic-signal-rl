from __future__ import annotations

from typing import Any

from app.core.config import TLS_ID

APPROACH_LANES: dict[str, list[str]] = {
    "north": ["N2C_0", "N2C_1"],
    "south": ["S2C_0", "S2C_1"],
    "east": ["E2C_0", "E2C_1"],
    "west": ["W2C_0", "W2C_1"],
}
APPROACH_EDGES = {direction: lanes[0].rsplit("_", 1)[0] for direction, lanes in APPROACH_LANES.items()}


def get_queues(conn) -> dict[str, int]:
    queues: dict[str, int] = {}
    for direction, lanes in APPROACH_LANES.items():
        queues[direction] = int(sum(conn.lane.getLastStepHaltingNumber(lane) for lane in lanes))
    return queues


def get_approach_vehicles(conn) -> dict[str, int]:
    counts: dict[str, int] = {}
    for direction, lanes in APPROACH_LANES.items():
        counts[direction] = int(sum(conn.lane.getLastStepVehicleNumber(lane) for lane in lanes))
    return counts


def get_vehicle_ids(conn) -> list[str]:
    return list(conn.vehicle.getIDList())


def get_avg_waiting(conn) -> float:
    ids = conn.vehicle.getIDList()
    if not ids:
        return 0.0
    total = 0.0
    for vehicle_id in ids:
        try:
            total += conn.vehicle.getWaitingTime(vehicle_id)
        except Exception:
            continue
    return round(total / max(1, len(ids)), 3)


def get_avg_speed(conn) -> float:
    ids = conn.vehicle.getIDList()
    if not ids:
        return 0.0
    total = 0.0
    for vehicle_id in ids:
        try:
            total += conn.vehicle.getSpeed(vehicle_id)
        except Exception:
            continue
    return round(total / max(1, len(ids)), 3)


def get_co2_rate(conn) -> float:
    """Total current CO2 emission rate in mg/s."""
    total = 0.0
    for vehicle_id in conn.vehicle.getIDList():
        try:
            total += conn.vehicle.getCO2Emission(vehicle_id)
        except Exception:
            continue
    return total


def get_vehicle_positions(conn, limit: int = 220) -> list[dict[str, Any]]:
    vehicles: list[dict[str, Any]] = []
    for vehicle_id in conn.vehicle.getIDList()[:limit]:
        try:
            x, y = conn.vehicle.getPosition(vehicle_id)
            angle = conn.vehicle.getAngle(vehicle_id)
            speed = conn.vehicle.getSpeed(vehicle_id)
            lane_id = conn.vehicle.getLaneID(vehicle_id)
            edge_id = conn.vehicle.getRoadID(vehicle_id)
        except Exception:
            continue
        vehicles.append(
            {
                "id": vehicle_id,
                "x": round(x, 2),
                "y": round(y, 2),
                "a": round(angle, 1),
                "v": round(speed, 2),
                "lane": lane_id,
                "edge": edge_id,
            }
        )
    return vehicles


def build_observation(conn, phase_index: int) -> list[float]:
    """Normalised DQN observation: 4 queues, average waiting time, current phase."""
    queues = get_queues(conn)
    avg_waiting = get_avg_waiting(conn)
    return [
        min(queues["north"], 30) / 30.0,
        min(queues["south"], 30) / 30.0,
        min(queues["east"], 30) / 30.0,
        min(queues["west"], 30) / 30.0,
        min(avg_waiting, 120.0) / 120.0,
        float(phase_index),
    ]


def signal_summary(conn, sim_time: float, mode: str, controller=None) -> dict[str, Any]:
    """Return a UI-friendly signal state for the live simulation."""
    if mode == "rl" and controller is not None:
        stage = controller.stage
        phase = controller.phase
        if stage == "green":
            name = "North-South" if phase == 0 else "East-West"
            north = south = "green" if phase == 0 else "red"
            east = west = "green" if phase == 1 else "red"
            stage_name = "GREEN"
        elif stage == "yellow":
            name = "North-South" if phase == 0 else "East-West"
            north = south = "yellow" if phase == 0 else "red"
            east = west = "yellow" if phase == 1 else "red"
            stage_name = "YELLOW"
        else:
            name = "All-Red Clearance"
            north = south = east = west = "red"
            stage_name = "ALL_RED"
        return {
            "phase": name,
            "stage": stage_name,
            "remaining": round(max(0.0, controller.remaining), 1),
            "green_elapsed": round(max(0.0, controller.green_elapsed), 1),
            "lights": {"north": north, "south": south, "east": east, "west": west},
            "index": phase,
            "strategy": "DQN",
        }

    try:
        index = int(conn.trafficlight.getPhase(TLS_ID))
        state = conn.trafficlight.getRedYellowGreenState(TLS_ID)
        next_switch = float(conn.trafficlight.getNextSwitch(TLS_ID))
        remaining = max(0.0, next_switch - sim_time)
    except Exception:
        index, state, remaining = 0, "gGGGgGGGrrrrrrrr", 0.0
    if index == 0:
        name, lights, stage_name = "North-South", {"north": "green", "south": "green", "east": "red", "west": "red"}, "GREEN"
    elif index == 1:
        name, lights, stage_name = "North-South", {"north": "yellow", "south": "yellow", "east": "red", "west": "red"}, "YELLOW"
    elif index == 3:
        name, lights, stage_name = "East-West", {"north": "red", "south": "red", "east": "green", "west": "green"}, "GREEN"
    elif index == 4:
        name, lights, stage_name = "East-West", {"north": "red", "south": "red", "east": "yellow", "west": "yellow"}, "YELLOW"
    else:
        name, lights, stage_name = "All-Red Clearance", {"north": "red", "south": "red", "east": "red", "west": "red"}, "ALL_RED"
    return {
        "phase": name,
        "stage": stage_name,
        "remaining": round(remaining, 1),
        "green_elapsed": 0.0,
        "lights": lights,
        "index": index,
        "strategy": "Fixed-time",
        "state_string": state,
    }
