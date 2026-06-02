"use client";

import { motion, AnimatePresence } from "framer-motion";
import type { DriverRaceState, TireCompound } from "./types/race";

const COMPOUND_COLOR: Record<TireCompound, string> = {
  SOFT:         "#E8002D",
  MEDIUM:       "#FFD700",
  HARD:         "#EEEEEE",
  INTERMEDIATE: "#39B54A",
  WET:          "#0067FF",
};

function formatGap(d: DriverRaceState, isLeader: boolean): string {
  if (isLeader) return "LEADER";
  const s = d.gapToLeader;
  // F1 lap times are always > 90 s — only flag genuine lap-down gaps
  if (s >= 90) {
    const laps = Math.floor(s / 90);
    return `+${laps} LAP${laps > 1 ? "S" : ""}`;
  }
  return `+${s.toFixed(3)}s`;
}

function formatLapTime(seconds: number): string {
  if (!seconds) return "—";
  const m = Math.floor(seconds / 60);
  const s = (seconds % 60).toFixed(3).padStart(6, "0");
  return `${m}:${s}`;
}

interface Props {
  drivers: DriverRaceState[];
  /** When true, flash a PIT badge on the player's row */
  pitPending?: boolean;
}

export default function TimingTower({ drivers, pitPending = false }: Props) {
  const sorted = [...drivers].sort((a, b) => a.position - b.position);

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Header */}
      <div className="px-3 py-2 border-b border-white/[0.06] flex items-center justify-between shrink-0">
        <span className="label-caps">Timing Tower</span>
        <span className="label-caps">{sorted.length} cars</span>
      </div>

      {/* Driver list */}
      <div className="flex-1 overflow-y-auto">
        <AnimatePresence initial={false}>
          {sorted.map((d) => {
            const isLeader = d.position === 1;
            const drs = d.gapAhead !== null && d.gapAhead <= 1.0;
            const compound = d.tireCompound;

            return (
              <motion.div
                key={d.code}
                layout
                layoutId={d.code}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ layout: { type: "spring", stiffness: 300, damping: 30 } }}
                className={[
                  "relative flex items-center gap-2 px-3 py-2 border-b border-white/[0.04]",
                  "transition-colors duration-300",
                  d.isPlayer
                    ? "bg-[#E8002D]/10 border-l-2 border-l-[#E8002D]"
                    : "border-l-2 border-l-transparent hover:bg-white/[0.025]",
                ].join(" ")}
              >
                {/* Team color bar */}
                <div
                  className="w-0.5 h-8 rounded-full shrink-0"
                  style={{ backgroundColor: d.teamColor }}
                />

                {/* Position */}
                <span
                  className={[
                    "font-mono font-black text-sm tabular-nums w-6 shrink-0",
                    d.isPlayer ? "text-f1-red" : "text-white/50",
                  ].join(" ")}
                >
                  P{d.position}
                </span>

                {/* Driver code */}
                <span className="font-mono font-bold text-sm text-white w-9 shrink-0">
                  {d.code}
                </span>

                {/* Tire dot + age */}
                <div className="flex items-center gap-1 shrink-0">
                  <span
                    className="w-2 h-2 rounded-full"
                    style={{ backgroundColor: COMPOUND_COLOR[compound] }}
                    title={compound}
                  />
                  <span className="font-mono text-[10px] text-white/40 tabular-nums">
                    {d.tireAge}
                  </span>
                </div>

                {/* Gap to leader */}
                <span
                  className={[
                    "font-mono text-[11px] tabular-nums flex-1 truncate",
                    isLeader ? "text-yellow-400 font-semibold" : "text-white/60",
                  ].join(" ")}
                >
                  {formatGap(d, isLeader)}
                </span>

                {/* Pit count */}
                {d.pitStops > 0 && (
                  <span className="font-mono text-[10px] text-white/30 shrink-0">
                    {d.pitStops}p
                  </span>
                )}

                {/* DRS indicator */}
                {drs && !isLeader && (
                  <span className="font-mono text-[9px] text-green-400 font-bold shrink-0">
                    DRS
                  </span>
                )}

                {/* PIT badge (flashing) — shown when player has a pit queued */}
                {d.isPlayer && pitPending && (
                  <motion.span
                    className="font-mono text-[9px] font-black shrink-0 px-1 rounded"
                    style={{ color: "#E8002D", backgroundColor: "rgba(232,0,45,0.15)" }}
                    animate={{ opacity: [1, 0.25, 1] }}
                    transition={{ repeat: Infinity, duration: 0.6 }}
                  >
                    PIT
                  </motion.span>
                )}

                {/* Player badge */}
                {d.isPlayer && !pitPending && (
                  <span className="font-mono text-[9px] text-f1-red font-bold shrink-0">
                    YOU
                  </span>
                )}
              </motion.div>
            );
          })}
        </AnimatePresence>
      </div>
    </div>
  );
}
