from __future__ import annotations

from pathlib import Path

PRESETS: dict[str, int] = {"low": 240, "medium": 520, "high": 850}
DIRECTIONS = ("north", "south", "east", "west")

# Through / left / right movements per approach, with their route edges.
MOVEMENTS: dict[str, list[tuple[str, str, str, float]]] = {
    "north": [
        ("NC", "N2C C2S", "through", 0.60),
        ("NE", "N2C C2E", "left", 0.20),
        ("NW", "N2C C2W", "right", 0.20),
    ],
    "south": [
        ("SC", "S2C C2N", "through", 0.60),
        ("SW", "S2C C2W", "left", 0.20),
        ("SE", "S2C C2E", "right", 0.20),
    ],
    "east": [
        ("EC", "E2C C2W", "through", 0.60),
        ("ES", "E2C C2S", "left", 0.20),
        ("EN", "E2C C2N", "right", 0.20),
    ],
    "west": [
        ("WC", "W2C C2E", "through", 0.60),
        ("WN", "W2C C2N", "left", 0.20),
        ("WS", "W2C C2S", "right", 0.20),
    ],
}


def resolve_demand(density: str, custom: dict[str, int] | None = None) -> dict[str, int]:
    if custom:
        return {direction: max(0, int(custom.get(direction, 0))) for direction in DIRECTIONS}
    return {direction: PRESETS.get(density, PRESETS["medium"]) for direction in DIRECTIONS}


def write_routes(
    path: Path,
    density: str = "medium",
    custom: dict[str, int] | None = None,
) -> dict[str, int]:
    demand = resolve_demand(density, custom)
    lines: list[str] = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<routes xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance" '
        'xsi:noNamespaceSchemaLocation="http://sumo.dlr.de/xsd/routes_file.xsd">',
        '    <vType id="car" vClass="passenger" accel="2.6" decel="4.5" sigma="0.55" '
        'length="5.0" minGap="2.5" maxSpeed="13.89" guiShape="passenger" '
        'emissionClass="HBEFA3/PC_G_EU4"/>',
    ]
    for direction in DIRECTIONS:
        for route_id, edges, _turn, share in MOVEMENTS[direction]:
            lines.append(f'    <route id="{route_id}" edges="{edges}"/>')
    for direction in DIRECTIONS:
        rate = demand[direction]
        for route_id, _edges, _turn, share in MOVEMENTS[direction]:
            vehs_per_hour = round(rate * share)
            if vehs_per_hour <= 0:
                continue
            lines.append(
                f'    <flow id="f_{route_id}" route="{route_id}" begin="0" end="86400" '
                f'vehsPerHour="{vehs_per_hour}" departLane="best" departSpeed="max"/>'
            )
    lines.append("</routes>")
    path.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return demand
