import type { LightColor } from "../types";

export function formatNumber(value: number | null | undefined, maximumFractionDigits = 1): string {
  if (value === null || value === undefined || Number.isNaN(value)) return "—";
  return new Intl.NumberFormat("en-US", { maximumFractionDigits }).format(value);
}

export function formatClock(seconds: number): string {
  const safe = Math.max(0, Math.floor(seconds));
  const h = Math.floor(safe / 3600);
  const m = Math.floor((safe % 3600) / 60);
  const s = safe % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function formatDateTime(value: string | null): string {
  if (!value) return "—";
  const date = new Date(value.endsWith("Z") ? value : `${value}Z`);
  if (Number.isNaN(date.getTime())) return value;
  return date.toLocaleString(undefined, {
    month: "short",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export const CONGESTION_TONE: Record<string, string> = {
  low: "text-emerald-400",
  moderate: "text-amber-300",
  high: "text-orange-400",
  severe: "text-rose-400",
};

export const LIGHT_CLASS: Record<LightColor, string> = {
  green: "bg-emerald-400 shadow-[0_0_14px_rgba(52,211,153,0.8)]",
  yellow: "bg-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.8)]",
  red: "bg-rose-500 shadow-[0_0_12px_rgba(244,63,94,0.55)]",
};

export function titleCase(value: string): string {
  return value.replace(/_/g, " ").replace(/\b\w/g, (char) => char.toUpperCase());
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}
