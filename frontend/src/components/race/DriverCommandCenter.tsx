"use client";

import { motion } from "framer-motion";
import type { DriverRaceState, TireCompound } from "./types/race";
import BoxButton from "./BoxButton";

const COMPOUND_COLOR: Record<TireCompound, string> = {
  SOFT:         "#E8002D",
  MEDIUM:       "#FFD700",
  HARD:         "#EEEEEE",
  INTERMEDIATE: "#39B54A",
  WET:          "#0067FF",
};

function formatLapTime(s: number): string {
  if (!s) return "—";
  const m = Math.floor(s / 60);
  const sec = (s % 60).toFixed(3).padStart(6, "0");
  return `${m}:${sec}`;
}

function TireHealthBar({ health }: { health: number }) {
  const pct = Math.round(health * 100);
  const color =
    health <= 0.2 ? "#E8002D" : health <= 0.4 ? "#F5A623" : "#00FF88";

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-1">
        <span className="label-caps">Tire Health</span>
        <span
          className="font-mono text-xs font-bold tabular-nums"
          style={{ color }}
        >
          {pct}%
        </span>
      </div>
      <div className="h-2 w-full rounded-full bg-white/10 overflow-hidden">
        <motion.div
          className="h-full rounded-full"
          style={{ backgroundColor: color }}
          animate={{ width: `${pct}%` }}
          transition={{ duration: 0.6, ease: "easeOut" }}
        />
      </div>
    </div>
  );
}

interface Props {
  driver: DriverRaceState | null;
  /** Called when player clicks BOX THIS LAP */
  onBoxClick: () => void;
  pitPending: boolean;
  safetyCar: boolean;
  raceComplete: boolean;
}

export default function DriverCommandCenter({
  driver,
  onBoxClick,
  pitPending,
  safetyCar,
  raceComplete,
}: Props) {
  if (!driver) {
    return (
      <div className="glass rounded-xl p-6 flex items-center justify-center h-48 text-white/20">
        <span className="font-mono text-sm">Waiting for telemetry…</span>
      </div>
    );
  }

  const compoundColor = COMPOUND_COLOR[driver.tireCompound];
  const boxDisabled = raceComplete || driver.isPitting;

  return (
    <div className="glass rounded-xl p-5 flex flex-col gap-4">
      {/* Top row: position + driver info */}
      <div className="flex items-start gap-4">
        {/* Large position */}
        <motion.div
          key={driver.position}
          initial={{ scale: 0.8, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          className="font-mono font-black leading-none text-f1-red shrink-0"
          style={{ fontSize: "4rem" }}
        >
          P{driver.position}
        </motion.div>

        {/* Driver + team */}
        <div className="flex-1 pt-1">
          <div className="flex items-center gap-2 mb-0.5">
            <div
              className="w-1 h-5 rounded-full shrink-0"
              style={{ backgroundColor: driver.teamColor }}
            />
            <span className="font-mono font-black text-lg uppercase text-white tracking-wide">
              {driver.code}
            </span>
          </div>
          <p className="font-mono text-xs text-white/50 truncate">{driver.name}</p>
          <p className="font-mono text-[10px] text-white/30 truncate">{driver.team}</p>
        </div>

        {/* Pit count badge */}
        <div className="glass-light rounded-lg px-3 py-2 text-center shrink-0">
          <p className="label-caps mb-0.5">Stops</p>
          <p className="font-mono font-black text-xl text-white">{driver.pitStops}</p>
        </div>
      </div>

      {/* Tire info */}
      <div
        className="flex items-center gap-3 px-4 py-3 rounded-lg border"
        style={{
          borderColor: `${compoundColor}44`,
          backgroundColor: `${compoundColor}11`,
        }}
      >
        <span
          className="w-3 h-3 rounded-full shrink-0"
          style={{ backgroundColor: compoundColor }}
        />
        <span className="font-mono font-bold text-sm text-white">
          {driver.tireCompound}
        </span>
        <div className="h-3 w-px bg-white/20" />
        <span className="font-mono text-sm text-white/60">
          {driver.tireAge} {driver.tireAge === 1 ? "lap" : "laps"}
        </span>
      </div>

      {/* Tire health bar */}
      <TireHealthBar health={driver.tireHealth} />

      {/* Gap row */}
      <div className="grid grid-cols-2 gap-3">
        <div className="glass-light rounded-lg px-4 py-3">
          <p className="label-caps mb-1">Gap Ahead</p>
          <p className="font-mono font-semibold text-base text-white/90 tabular-nums">
            {driver.position === 1
              ? "LEADER"
              : driver.gapAhead !== null
              ? `+${driver.gapAhead.toFixed(3)}s`
              : "—"}
          </p>
        </div>
        <div className="glass-light rounded-lg px-4 py-3">
          <p className="label-caps mb-1">Gap Behind</p>
          <p className="font-mono font-semibold text-base text-white/90 tabular-nums">
            {driver.gapBehind !== null ? `${driver.gapBehind.toFixed(3)}s` : "—"}
          </p>
        </div>
      </div>

      {/* Last lap */}
      <div className="flex items-center justify-between">
        <span className="label-caps">Last Lap</span>
        <span className="font-mono font-bold text-sm text-white tabular-nums">
          {formatLapTime(driver.lastLapTime)}
        </span>
      </div>

      {/* ── BOX THIS LAP ─────────────────────────────────────────────── */}
      <div className="border-t border-white/[0.06] pt-3">
        <BoxButton
          pitStops={driver.pitStops}
          disabled={boxDisabled}
          pitPending={pitPending}
          safetyCar={safetyCar}
          onClick={onBoxClick}
        />
      </div>
    </div>
  );
}
