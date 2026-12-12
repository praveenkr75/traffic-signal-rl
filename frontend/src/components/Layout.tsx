import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router-dom";
import {
  Activity,
  BarChart3,
  Bell,
  CheckCircle2,
  Cpu,
  History,
  LayoutDashboard,
  Menu,
  Settings2,
  ShieldAlert,
  SlidersHorizontal,
  Wifi,
  WifiOff,
  X,
  XCircle,
} from "lucide-react";
import { useApp } from "../context/AppContext";
import { formatClock } from "../lib/format";

export const NAV_ITEMS = [
  { to: "/", label: "Overview", icon: LayoutDashboard, end: true },
  { to: "/simulation", label: "Live Simulation", icon: Activity },
  { to: "/signal", label: "Signal Control", icon: SlidersHorizontal },
  { to: "/training", label: "RL Training", icon: Cpu },
  { to: "/analytics", label: "Analytics", icon: BarChart3 },
  { to: "/history", label: "Experiment History", icon: History },
  { to: "/settings", label: "Settings", icon: Settings2 },
];

export function PageHeader({
  title,
  description,
  actions,
  eyebrow,
}: {
  title: string;
  description?: string;
  actions?: React.ReactNode;
  eyebrow?: string;
}) {
  return (
    <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
      <div>
        {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
        <h1 className="text-xl font-semibold tracking-tight text-slate-50">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-xs leading-relaxed text-slate-500">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

function Sidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { state, health, connected } = useApp();
  return (
    <div className="flex h-full flex-col gap-6 border-r border-white/[0.06] bg-night-900/70 px-4 py-5">
      <div className="flex items-center gap-3 px-1">
        <span className="grid h-9 w-9 place-items-center rounded-xl border border-accent-400/30 bg-accent-400/10 text-accent-300 shadow-glow">
          <Activity size={18} />
        </span>
        <div className="min-w-0">
          <p className="text-sm font-semibold tracking-tight text-slate-100">TrafficRL</p>
          <p className="truncate text-[10px] uppercase tracking-[0.16em] text-slate-500">Signal Optimization</p>
        </div>
      </div>

      <nav className="flex flex-1 flex-col gap-1">
        {NAV_ITEMS.map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              `group flex items-center gap-3 rounded-lg px-3 py-2 text-xs font-medium transition-colors ${
                isActive
                  ? "bg-accent-400/10 text-accent-200 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.18)]"
                  : "text-slate-400 hover:bg-white/[0.04] hover:text-slate-200"
              }`
            }
          >
            <item.icon size={15} strokeWidth={1.9} />
            {item.label}
          </NavLink>
        ))}
      </nav>

      <div className="space-y-2 rounded-xl border border-white/[0.06] bg-night-950/50 p-3">
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500">Control mode</span>
          <span className="font-medium text-slate-200">{state?.mode === "rl" ? "DQN adaptive" : "Fixed-time"}</span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500">Simulation</span>
          <span className={`font-medium ${state?.running ? "text-emerald-300" : "text-slate-400"}`}>
            {state?.running ? (state.paused ? "Paused" : "Running") : "Idle"}
          </span>
        </div>
        <div className="flex items-center justify-between text-[11px]">
          <span className="text-slate-500">SUMO</span>
          <span className={health?.sumo_available ? "font-medium text-emerald-300" : "font-medium text-rose-300"}>
            {health?.sumo_available ? "Available" : "Not found"}
          </span>
        </div>
        <div className="flex items-center gap-1.5 border-t border-white/5 pt-2 text-[10px] text-slate-500">
          {connected ? <Wifi size={11} className="text-emerald-400" /> : <WifiOff size={11} className="text-rose-400" />}
          {connected ? "Live socket connected" : "Reconnecting to backend"}
        </div>
      </div>
    </div>
  );
}

function Topbar({ onMenu }: { onMenu: () => void }) {
  const { state, health, connected, events } = useApp();
  const [showNotifications, setShowNotifications] = useState(false);
  const status = state?.running ? (state.paused ? "Paused" : "Running") : "Idle";
  const statusTone = !state?.running
    ? "border-white/10 bg-white/[0.04] text-slate-400"
    : state.paused
      ? "border-amber-300/25 bg-amber-300/10 text-amber-200"
      : "border-emerald-400/25 bg-emerald-400/10 text-emerald-300";

  return (
    <header className="sticky top-0 z-30 flex flex-wrap items-center gap-3 border-b border-white/[0.06] bg-night-950/80 px-4 py-3 backdrop-blur-xl lg:px-6">
      <button
        type="button"
        onClick={onMenu}
        className="rounded-lg border border-white/10 p-2 text-slate-400 lg:hidden"
        aria-label="Open navigation"
      >
        <Menu size={16} />
      </button>

      <div className="mr-auto min-w-0">
        <p className="truncate text-xs font-semibold tracking-tight text-slate-200">
          Traffic Signal Optimization Using Reinforcement Learning
        </p>
        <p className="text-[10px] uppercase tracking-[0.18em] text-slate-500">SUMO + TraCI · PyTorch DQN</p>
      </div>

      <span className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium ${statusTone}`}>
        <span className="h-1.5 w-1.5 rounded-full bg-current" />
        {status}
      </span>

      <span
        className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] sm:inline-flex ${
          connected ? "border-white/10 bg-white/[0.03] text-slate-300" : "border-rose-500/30 bg-rose-500/10 text-rose-300"
        }`}
      >
        {connected ? <Wifi size={11} /> : <WifiOff size={11} />}
        {connected ? "Backend online" : "Offline"}
      </span>

      <span className="hidden items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.03] px-2.5 py-1 font-mono text-[11px] text-slate-300 md:inline-flex">
        T+{formatClock(state?.sim_time ?? 0)}
      </span>

      <div className="relative">
        <button
          type="button"
          onClick={() => setShowNotifications((value) => !value)}
          className="relative rounded-lg border border-white/10 p-2 text-slate-400 transition hover:text-slate-200"
          aria-label="Notifications"
        >
          <Bell size={15} />
          {events.length > 0 && (
            <span className="absolute right-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-accent-400 shadow-[0_0_6px_rgba(34,211,238,0.9)]" />
          )}
        </button>
        {showNotifications && (
          <div className="absolute right-0 top-11 z-40 w-80 overflow-hidden rounded-xl border border-white/10 bg-night-900/98 shadow-2xl backdrop-blur">
            <div className="flex items-center justify-between border-b border-white/5 px-3 py-2">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">System events</p>
              <button type="button" onClick={() => setShowNotifications(false)} className="text-slate-500 hover:text-slate-300">
                <X size={13} />
              </button>
            </div>
            <div className="max-h-72 overflow-y-auto">
              {events.length === 0 && <p className="px-3 py-6 text-center text-xs text-slate-500">No events yet.</p>}
              {events.map((event, index) => (
                <div key={`${event.time}-${index}`} className="flex gap-2 border-b border-white/5 px-3 py-2 last:border-0">
                  {event.level === "error" ? (
                    <XCircle size={13} className="mt-0.5 shrink-0 text-rose-400" />
                  ) : event.level === "warning" ? (
                    <ShieldAlert size={13} className="mt-0.5 shrink-0 text-amber-300" />
                  ) : (
                    <CheckCircle2 size={13} className="mt-0.5 shrink-0 text-emerald-400" />
                  )}
                  <div className="min-w-0">
                    <p className="text-[11px] leading-relaxed text-slate-300">{event.message}</p>
                    <p className="mt-0.5 font-mono text-[10px] text-slate-600">{event.time}</p>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="flex items-center gap-2 rounded-full border border-white/10 bg-white/[0.03] py-1 pl-1 pr-3">
        <span className="grid h-6 w-6 place-items-center rounded-full bg-accent-400/15 text-[10px] font-semibold text-accent-200">
          RL
        </span>
        <div className="leading-tight">
          <p className="text-[10px] font-medium text-slate-300">Final year project</p>
          <p className="text-[9px] text-slate-500">{health?.database === "online" ? "Database online" : "Database offline"}</p>
        </div>
      </div>
    </header>
  );
}

function Toast() {
  const { toast } = useApp();
  if (!toast) return null;
  const tone =
    toast.kind === "success"
      ? "border-emerald-400/30 bg-emerald-500/10 text-emerald-200"
      : toast.kind === "info"
        ? "border-accent-400/30 bg-accent-400/10 text-accent-200"
        : "border-rose-500/30 bg-rose-500/10 text-rose-200";
  return (
    <div className={`fixed bottom-5 right-5 z-50 max-w-sm rounded-xl border px-4 py-3 text-xs shadow-2xl backdrop-blur ${tone}`}>
      {toast.message}
    </div>
  );
}

export default function Layout() {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  const current = NAV_ITEMS.find((item) => (item.end ? location.pathname === item.to : location.pathname.startsWith(item.to)));

  return (
    <div className="min-h-screen lg:grid lg:grid-cols-dashboard">
      <aside className="hidden lg:block lg:sticky lg:top-0 lg:h-screen">
        <Sidebar />
      </aside>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <div className="absolute inset-0 bg-night-950/80 backdrop-blur" onClick={() => setMenuOpen(false)} />
          <div className="absolute left-0 top-0 h-full w-72 bg-night-900">
            <Sidebar onNavigate={() => setMenuOpen(false)} />
          </div>
        </div>
      )}

      <div className="flex min-h-screen min-w-0 flex-col">
        <Topbar onMenu={() => setMenuOpen(true)} />
        <main className="flex-1 px-4 py-5 lg:px-6 lg:py-6" data-page={current?.label}>
          <Outlet />
        </main>
        <footer className="border-t border-white/[0.06] px-4 py-3 text-[10px] text-slate-600 lg:px-6">
          All metrics stream from a live SUMO simulation through TraCI. No simulated or estimated values are shown.
        </footer>
      </div>
      <Toast />
    </div>
  );
}
