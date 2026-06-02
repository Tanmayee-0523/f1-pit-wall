"use client";

import { motion } from "framer-motion";
import type { DriverRaceState } from "./types/race";

type WindowState = "CRITICAL" | "OPEN" | "EARLY";

function getPitWindow(driver: DriverRaceState, lapsRemaining: number): WindowState {
  if (driver.tireHealth <= 0.3) return "CRITICAL";
  if (driver.tireAge >= 25 && lapsRemaining > 5) return "OPEN";
  return "EARLY";
}

const WINDOW_CONFIG: Record<
  WindowState,
  { color: string; bg: string; border: string; icon: string; desc: string }
> = {
  CRITICAL: {
    color: "#E8002D",
    bg: "rgba(232,0,45,0.12)",
    border: "rgba(232,0,45,0.4)",
    icon: "⚠",
    desc: "Tires past performance cliff — box NOW",
  },
  OPEN: {
    color: "#00FF88",
    bg: "rgba(0,255,136,0.08)",
    border: "rgba(0,255,136,0.3)",
    icon: "✓",
    desc: "Good window to pit — undercut window open",
  },
  EARLY: {
    color: "#F5A623",
    bg: "rgba(245,166,35,0.08)",
    border: "rgba(245,166,35,0.3)",
    icon: "◎",
    desc: "Tires still in window — consider staying out",
  },
};

interface Props {
  driver: DriverRaceState | null;
  lapsRemaining: number;
}

export default function PitWindowIndicator({ driver, lapsRemaining }: Props) {
  if (!driver) return null;

  const state = getPitWindow(driver, lapsRemaining);
  const cfg = WINDOW_CONFIG[state];

  return (
    <motion.div
      key={state}
      initial={{ opacity: 0, y: 4 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.3 }}
      className="rounded-xl p-4 border"
      style={{ backgroundColor: cfg.bg, borderColor: cfg.border }}
    >
      <div className="flex items-center justify-between mb-2">
        <span className="label-caps">Pit Window</span>
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs" style={{ color: cfg.color }}>
            {cfg.icon}
          </span>
          <span
            className="font-mono font-black text-sm tracking-widest uppercase"
            style={{ color: cfg.color }}
          >
            {state}
          </span>
        </div>
      </div>
      <p className="font-mono text-[11px] text-white/40">{cfg.desc}</p>

      {/* Tire age progress within expected window */}
      <div className="mt-3">
        <div className="flex items-center justify-between mb-1">
          <span className="label-caps">Tire age</span>
          <span className="font-mono text-[10px] text-white/40">
            {driver.tireAge} / ~28 laps (est. cliff)
          </span>
        </div>
        <div className="h-1.5 w-full rounded-full bg-white/[0.07] overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: cfg.color }}
            animate={{ width: `${Math.min(100, (driver.tireAge / 28) * 100)}%` }}
            transition={{ duration: 0.5 }}
          />
        </div>
      </div>
    </motion.div>
  );
}
