import type { LightColor, SimulationState } from "../types";

const ROAD = "#0d1a2b";
const ROAD_EDGE = "rgba(148,163,184,0.16)";
const SCALE = 1.25;
const CENTER = 300;

const LIGHT_FILL: Record<LightColor, string> = {
  green: "#34d399",
  yellow: "#fcd34d",
  red: "#f43f5e",
};

function toPixel(value: number): number {
  return CENTER + value * SCALE;
}

function SignalHead({ lights, x, y, label }: { lights: LightColor; x: number; y: number; label: string }) {
  const order: LightColor[] = ["red", "yellow", "green"];
  return (
    <g>
      <rect x={x - 7} y={y - 22} width={14} height={44} rx={4} fill="#050b16" stroke="rgba(255,255,255,0.14)" />
      {order.map((color, index) => {
        const active = lights === color;
        return (
          <circle
            key={color}
            cx={x}
            cy={y - 14 + index * 14}
            r={4}
            fill={active ? LIGHT_FILL[color] : "#1e293b"}
            opacity={active ? 1 : 0.75}
            style={active ? { filter: `drop-shadow(0 0 5px ${LIGHT_FILL[color]})` } : undefined}
          />
        );
      })}
      <text x={x} y={y + 34} textAnchor="middle" fontSize={9} fill="#64748b">
        {label}
      </text>
    </g>
  );
}

export default function IntersectionCanvas({
  state,
  height = 440,
  showQueue = true,
}: {
  state: SimulationState | null;
  height?: number;
  showQueue?: boolean;
}) {
  const vehicles = state?.vehicles ?? [];
  const lights = state?.signal?.lights ?? { north: "red", south: "red", east: "red", west: "red" };
  const queues = state?.queues ?? { north: 0, south: 0, east: 0, west: 0 };
  const running = Boolean(state?.running);

  return (
    <div className="relative overflow-hidden rounded-xl border border-white/[0.06] bg-night-950/70" style={{ height }}>
      <div className="pointer-events-none absolute inset-0 grid-bg opacity-60" />
      <svg viewBox="0 0 600 600" className="relative h-full w-full">
        <defs>
          <linearGradient id="roadFill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#0b1728" />
            <stop offset="100%" stopColor="#0d1c2e" />
          </linearGradient>
          <filter id="vehicleGlow" x="-60%" y="-60%" width="220%" height="220%">
            <feGaussianBlur stdDeviation="2.4" result="blur" />
            <feMerge>
              <feMergeNode in="blur" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>
        </defs>

        {/* roads */}
        <rect x={CENTER - 42} y={0} width={84} height={600} fill="url(#roadFill)" />
        <rect x={0} y={CENTER - 42} width={600} height={84} fill="url(#roadFill)" />
        <rect x={CENTER - 42} y={CENTER - 42} width={84} height={84} fill="#0f2033" />

        {/* road edges */}
        <line x1={CENTER - 42} y1={0} x2={CENTER - 42} y2={CENTER - 42} stroke={ROAD_EDGE} />
        <line x1={CENTER + 42} y1={0} x2={CENTER + 42} y2={CENTER - 42} stroke={ROAD_EDGE} />
        <line x1={CENTER - 42} y1={CENTER + 42} x2={CENTER - 42} y2={600} stroke={ROAD_EDGE} />
        <line x1={CENTER + 42} y1={CENTER + 42} x2={CENTER + 42} y2={600} stroke={ROAD_EDGE} />
        <line x1={0} y1={CENTER - 42} x2={CENTER - 42} y2={CENTER - 42} stroke={ROAD_EDGE} />
        <line x1={0} y1={CENTER + 42} x2={CENTER - 42} y2={CENTER + 42} stroke={ROAD_EDGE} />
        <line x1={CENTER + 42} y1={CENTER - 42} x2={600} y2={CENTER - 42} stroke={ROAD_EDGE} />
        <line x1={CENTER + 42} y1={CENTER + 42} x2={600} y2={CENTER + 42} stroke={ROAD_EDGE} />

        {/* lane separators */}
        <line x1={CENTER} y1={0} x2={CENTER} y2={CENTER - 42} stroke="rgba(250,204,21,0.35)" strokeDasharray="10 12" />
        <line x1={CENTER} y1={CENTER + 42} x2={CENTER} y2={600} stroke="rgba(250,204,21,0.35)" strokeDasharray="10 12" />
        <line x1={0} y1={CENTER} x2={CENTER - 42} y2={CENTER} stroke="rgba(250,204,21,0.35)" strokeDasharray="10 12" />
        <line x1={CENTER + 42} y1={CENTER} x2={600} y2={CENTER} stroke="rgba(250,204,21,0.35)" strokeDasharray="10 12" />

        {/* stop lines */}
        <line x1={CENTER - 42} y1={CENTER - 42} x2={CENTER + 42} y2={CENTER - 42} stroke="rgba(226,232,240,0.35)" strokeWidth={2} />
        <line x1={CENTER - 42} y1={CENTER + 42} x2={CENTER + 42} y2={CENTER + 42} stroke="rgba(226,232,240,0.35)" strokeWidth={2} />
        <line x1={CENTER - 42} y1={CENTER - 42} x2={CENTER - 42} y2={CENTER + 42} stroke="rgba(226,232,240,0.35)" strokeWidth={2} />
        <line x1={CENTER + 42} y1={CENTER - 42} x2={CENTER + 42} y2={CENTER + 42} stroke="rgba(226,232,240,0.35)" strokeWidth={2} />

        {/* approach labels */}
        {showQueue && (
          <g fontSize={11} fontWeight={600}>
            <text x={CENTER - 58} y={26} textAnchor="end" fill="#94a3b8">
              N · {queues.north}
            </text>
            <text x={CENTER - 58} y={590} textAnchor="end" fill="#94a3b8">
              S · {queues.south}
            </text>
            <text x={24} y={CENTER - 54} fill="#94a3b8">
              W · {queues.west}
            </text>
            <text x={576} y={CENTER - 54} textAnchor="end" fill="#94a3b8">
              E · {queues.east}
            </text>
          </g>
        )}

        {/* vehicles */}
        <g filter="url(#vehicleGlow)">
          {vehicles.map((vehicle) => {
            const stopped = vehicle.v < 0.5;
            const color = stopped ? "#fb7185" : "#22d3ee";
            return (
              <g key={vehicle.id} transform={`translate(${toPixel(vehicle.x)}, ${CENTER - vehicle.y * SCALE}) rotate(${-vehicle.a})`}>
                <rect x={-4.5} y={-2.6} width={9} height={5.2} rx={1.4} fill={color} opacity={0.95} />
              </g>
            );
          })}
        </g>

        {/* signal heads */}
        <SignalHead lights={lights.north} x={CENTER - 76} y={CENTER - 84} label="N" />
        <SignalHead lights={lights.south} x={CENTER + 76} y={CENTER + 84} label="S" />
        <SignalHead lights={lights.west} x={CENTER - 82} y={CENTER + 76} label="W" />
        <SignalHead lights={lights.east} x={CENTER + 82} y={CENTER - 76} label="E" />

        {!running && (
          <g>
            <rect x={CENTER - 96} y={CENTER + 108} width={192} height={30} rx={8} fill="rgba(5,11,22,0.9)" stroke="rgba(255,255,255,0.1)" />
            <text x={CENTER} y={CENTER + 127} textAnchor="middle" fontSize={11} fill="#64748b">
              Simulation idle — press Start
            </text>
          </g>
        )}
      </svg>

      <div className="pointer-events-none absolute left-3 top-3 flex flex-wrap items-center gap-2">
        <span className="rounded-md border border-white/10 bg-night-950/80 px-2 py-1 text-[10px] font-medium uppercase tracking-wider text-slate-400">
          TraCI live feed
        </span>
        <span className="rounded-md border border-white/10 bg-night-950/80 px-2 py-1 font-mono text-[10px] text-slate-400">
          {vehicles.length} vehicles
        </span>
      </div>
      <div className="pointer-events-none absolute bottom-3 right-3 rounded-md border border-white/10 bg-night-950/80 px-2 py-1 font-mono text-[10px] text-slate-400">
        {state?.signal?.phase ?? "no signal"} · {state?.signal?.remaining ?? 0}s
      </div>
    </div>
  );
}
