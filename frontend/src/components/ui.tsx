import type { ButtonHTMLAttributes, ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

type Tone = "cyan" | "emerald" | "amber" | "rose" | "slate" | "violet";

const TONE_BADGE: Record<Tone, string> = {
  cyan: "border-accent-400/25 bg-accent-400/10 text-accent-300",
  emerald: "border-emerald-400/25 bg-emerald-400/10 text-emerald-300",
  amber: "border-amber-300/25 bg-amber-300/10 text-amber-200",
  rose: "border-rose-400/25 bg-rose-400/10 text-rose-300",
  slate: "border-white/10 bg-white/5 text-slate-300",
  violet: "border-violet-400/25 bg-violet-400/10 text-violet-300",
};

const TONE_ICON: Record<Tone, string> = {
  cyan: "bg-accent-400/10 text-accent-300",
  emerald: "bg-emerald-400/10 text-emerald-300",
  amber: "bg-amber-300/10 text-amber-200",
  rose: "bg-rose-400/10 text-rose-300",
  slate: "bg-white/5 text-slate-300",
  violet: "bg-violet-400/10 text-violet-300",
};

export function Badge({
  children,
  tone = "slate",
  dot = false,
  className = "",
}: {
  children: ReactNode;
  tone?: Tone;
  dot?: boolean;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-[11px] font-medium leading-none ${TONE_BADGE[tone]} ${className}`}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" />}
      {children}
    </span>
  );
}

export function Panel({
  title,
  subtitle,
  actions,
  children,
  className = "",
  bodyClassName = "px-5 pb-5",
  eyebrow,
}: {
  title?: string;
  subtitle?: string;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
  eyebrow?: string;
}) {
  return (
    <section className={`card ${className}`}>
      {(title || actions || eyebrow) && (
        <header className="flex flex-wrap items-start justify-between gap-3 px-5 pb-3 pt-5">
          <div>
            {eyebrow && <p className="eyebrow mb-1.5">{eyebrow}</p>}
            {title && <h2 className="text-sm font-semibold tracking-tight text-slate-100">{title}</h2>}
            {subtitle && <p className="mt-1 text-xs leading-relaxed text-slate-500">{subtitle}</p>}
          </div>
          {actions && <div className="flex items-center gap-2">{actions}</div>}
        </header>
      )}
      <div className={bodyClassName}>{children}</div>
    </section>
  );
}

export function StatCard({
  label,
  value,
  unit,
  hint,
  icon: Icon,
  tone = "cyan",
  footer,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  hint?: string;
  icon: LucideIcon;
  tone?: Tone;
  footer?: ReactNode;
}) {
  return (
    <div className="card card-hover group relative overflow-hidden p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="eyebrow">{label}</p>
        <span className={`rounded-lg p-2 ${TONE_ICON[tone]}`}>
          <Icon size={16} strokeWidth={1.8} />
        </span>
      </div>
      <div className="mt-3 flex items-baseline gap-1.5">
        <span className="text-[26px] font-semibold leading-none tracking-tight text-slate-50">{value}</span>
        {unit && <span className="text-xs text-slate-500">{unit}</span>}
      </div>
      {hint && <p className="mt-2 text-[11px] leading-relaxed text-slate-500">{hint}</p>}
      {footer && <div className="mt-3">{footer}</div>}
      <div className="pointer-events-none absolute -right-8 -top-10 h-24 w-24 rounded-full bg-accent-400/5 blur-2xl transition group-hover:bg-accent-400/10" />
    </div>
  );
}

type ButtonVariant = "primary" | "secondary" | "ghost" | "danger" | "success";

const BUTTON_VARIANT: Record<ButtonVariant, string> = {
  primary:
    "bg-accent-400 text-night-950 hover:bg-accent-300 border border-accent-300/40 shadow-[0_8px_24px_-12px_rgba(34,211,238,0.6)]",
  secondary: "bg-white/[0.04] text-slate-200 hover:bg-white/[0.08] border border-white/10",
  ghost: "bg-transparent text-slate-400 hover:bg-white/5 hover:text-slate-200 border border-transparent",
  danger: "bg-rose-500/15 text-rose-300 hover:bg-rose-500/25 border border-rose-500/30",
  success: "bg-emerald-400/15 text-emerald-300 hover:bg-emerald-400/25 border border-emerald-400/30",
};

export function Button({
  children,
  variant = "secondary",
  size = "md",
  icon: Icon,
  className = "",
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: ButtonVariant;
  size?: "sm" | "md" | "icon";
  icon?: LucideIcon;
}) {
  const sizes = {
    sm: "h-8 px-3 text-xs gap-1.5",
    md: "h-9 px-4 text-xs gap-2",
    icon: "h-9 w-9 justify-center",
  };
  return (
    <button
      className={`inline-flex items-center rounded-lg font-medium transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-40 ${sizes[size]} ${BUTTON_VARIANT[variant]} ${className}`}
      {...props}
    >
      {Icon && <Icon size={14} strokeWidth={2} />}
      {children}
    </button>
  );
}

export function Segmented<T extends string>({
  options,
  value,
  onChange,
  className = "",
  disabled = false,
}: {
  options: { value: T; label: string; icon?: LucideIcon }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
  disabled?: boolean;
}) {
  return (
    <div className={`inline-flex rounded-lg border border-white/10 bg-night-900/60 p-1 ${className}`}>
      {options.map((option) => {
        const active = option.value === value;
        const Icon = option.icon;
        return (
          <button
            key={option.value}
            type="button"
            disabled={disabled}
            onClick={() => onChange(option.value)}
            className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors disabled:opacity-50 ${
              active ? "bg-accent-400/15 text-accent-200 shadow-[inset_0_0_0_1px_rgba(34,211,238,0.25)]" : "text-slate-500 hover:text-slate-300"
            }`}
          >
            {Icon && <Icon size={13} />}
            {option.label}
          </button>
        );
      })}
    </div>
  );
}

export function ProgressBar({ value, max = 100, tone = "cyan", className = "" }: { value: number; max?: number; tone?: Tone; className?: string }) {
  const colors: Record<Tone, string> = {
    cyan: "bg-accent-400",
    emerald: "bg-emerald-400",
    amber: "bg-amber-300",
    rose: "bg-rose-400",
    slate: "bg-slate-400",
    violet: "bg-violet-400",
  };
  const percent = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
  return (
    <div className={`h-1.5 overflow-hidden rounded-full bg-white/[0.06] ${className}`}>
      <div className={`h-full rounded-full transition-all duration-500 ${colors[tone]}`} style={{ width: `${percent}%` }} />
    </div>
  );
}

export function EmptyState({
  title,
  description,
  icon: Icon = Inbox,
  action,
}: {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/10 bg-white/[0.01] px-6 py-10 text-center">
      <span className="rounded-xl bg-white/[0.04] p-3 text-slate-500">
        <Icon size={20} />
      </span>
      <div>
        <p className="text-sm font-medium text-slate-300">{title}</p>
        <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-slate-500">{description}</p>
      </div>
      {action}
    </div>
  );
}

export function SignalLights({ lights, compact = false }: { lights: { north: string; south: string; east: string; west: string }; compact?: boolean }) {
  const ordered: ("north" | "south" | "east" | "west")[] = ["north", "south", "east", "west"];
  return (
    <div className={`grid grid-cols-2 ${compact ? "gap-2" : "gap-3"}`}>
      {ordered.map((direction) => {
        const color = lights[direction];
        return (
          <div key={direction} className="flex items-center gap-2 rounded-lg border border-white/5 bg-night-900/70 px-2.5 py-2">
            <div className="flex flex-col gap-1 rounded-md border border-white/5 bg-night-950/80 p-1">
              {(["red", "yellow", "green"] as const).map((slot) => (
                <span
                  key={slot}
                  className={`h-2 w-2 rounded-full ${
                    color === slot
                      ? slot === "green"
                        ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.9)]"
                        : slot === "yellow"
                          ? "bg-amber-300 shadow-[0_0_8px_rgba(252,211,77,0.9)]"
                          : "bg-rose-500 shadow-[0_0_8px_rgba(244,63,94,0.7)]"
                      : "bg-white/10"
                  }`}
                />
              ))}
            </div>
            <div>
              <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">{direction.slice(0, 1)}</p>
              <p className="text-[10px] capitalize text-slate-500">{color}</p>
            </div>
          </div>
        );
      })}
    </div>
  );
}

export function CongestionGauge({ score, level }: { score: number; level: string }) {
  const radius = 46;
  const circumference = Math.PI * radius;
  const offset = circumference - (Math.min(100, Math.max(0, score)) / 100) * circumference;
  const color = level === "severe" || level === "high" ? "#fb7185" : level === "moderate" ? "#fbbf24" : "#34d399";
  return (
    <div className="flex flex-col items-center">
      <svg viewBox="0 0 120 70" className="w-full max-w-[180px]">
        <path d="M 14 60 A 46 46 0 0 1 106 60" fill="none" stroke="rgba(255,255,255,0.07)" strokeWidth="10" strokeLinecap="round" />
        <path
          d="M 14 60 A 46 46 0 0 1 106 60"
          fill="none"
          stroke={color}
          strokeWidth="10"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          className="transition-all duration-700"
          style={{ filter: `drop-shadow(0 0 6px ${color}66)` }}
        />
        <text x="60" y="54" textAnchor="middle" className="fill-slate-100" style={{ fontSize: 20, fontWeight: 600 }}>
          {Math.round(score)}%
        </text>
      </svg>
      <p className="mt-1 text-xs capitalize text-slate-400">{level} congestion</p>
    </div>
  );
}
