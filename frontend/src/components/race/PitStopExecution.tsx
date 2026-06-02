"use client";

import { motion, AnimatePresence } from "framer-motion";
import type { TireCompound } from "./types/race";

const COMPOUND_COLOR: Record<TireCompound, string> = {
  SOFT:         "#E8002D",
  MEDIUM:       "#FFD700",
  HARD:         "#EEEEEE",
  INTERMEDIATE: "#39B54A",
  WET:          "#0067FF",
};

interface Props {
  /** Compound being fitted — shown while pit is in progress */
  compound: TireCompound;
  /** Stop number (1-indexed) */
  stopNumber: number;
  /** True while waiting for backend confirmation */
  pitPending: boolean;
  /** Brief true flash after backend confirms the pit */
  pitComplete: boolean;
}

export default function PitStopExecution({
  compound,
  stopNumber,
  pitPending,
  pitComplete,
}: Props) {
  const show = pitPending || pitComplete;
  const color = COMPOUND_COLOR[compound];

  return (
    <AnimatePresence>
      {show && (
        <motion.div
          key="pit-exec"
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{ opacity: 1, scale: 1 }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.25 }}
          className="rounded-xl border p-4 flex flex-col gap-3"
          style={{
            borderColor: pitComplete ? "#00FF8866" : `${color}44`,
            backgroundColor: pitComplete ? "rgba(0,255,136,0.07)" : `${color}0D`,
          }}
        >
          {pitComplete ? (
            /* ── Completion flash ───────────────────────────────── */
            <motion.div
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3"
            >
              <motion.span
                className="text-xl"
                initial={{ scale: 0 }}
                animate={{ scale: [0, 1.3, 1] }}
                transition={{ duration: 0.4 }}
              >
                ✅
              </motion.span>
              <div>
                <p className="font-mono font-black text-sm text-[#00FF88] uppercase tracking-widest">
                  Pit Complete
                </p>
                <p className="font-mono text-[10px] text-white/40">
                  Stop {stopNumber} — {compound} fitted
                </p>
              </div>
            </motion.div>
          ) : (
            /* ── In-progress state ──────────────────────────────── */
            <>
              {/* Header */}
              <div className="flex items-center justify-between">
                <motion.span
                  className="font-mono font-black text-sm uppercase tracking-widest"
                  style={{ color }}
                  animate={{ opacity: [1, 0.35, 1] }}
                  transition={{ repeat: Infinity, duration: 0.75 }}
                >
                  ◼ PIT LANE
                </motion.span>
                <span className="font-mono text-[10px] text-white/30 tabular-nums">
                  STOP {stopNumber}
                </span>
              </div>

              {/* Compound being fitted */}
              <div className="flex items-center gap-2">
                <div
                  className="w-4 h-4 rounded-full shrink-0"
                  style={{ backgroundColor: color }}
                />
                <span className="font-mono text-sm text-white/70">
                  FITTING{" "}
                  <span className="font-black" style={{ color }}>
                    {compound}
                  </span>
                </span>
              </div>

              {/* Progress bar — animates from 0 → 100 % over one lap interval */}
              <div className="h-1 w-full rounded-full bg-white/10 overflow-hidden">
                <motion.div
                  className="h-full rounded-full"
                  style={{ backgroundColor: color }}
                  initial={{ width: "0%" }}
                  animate={{ width: "100%" }}
                  transition={{ duration: 1.8, ease: "linear" }}
                />
              </div>
            </>
          )}
        </motion.div>
      )}
    </AnimatePresence>
  );
}
