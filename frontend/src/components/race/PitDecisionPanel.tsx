"use client";

import { motion, AnimatePresence } from "framer-motion";
import type { DriverRaceState, TireCompound } from "./types/race";
import StrategyAnalyzer from "./StrategyAnalyzer";
import PitStopExecution from "./PitStopExecution";

interface Props {
  driver: DriverRaceState | null;
  lapsRemaining: number;
  safetyCar: boolean;
  pitPending: boolean;
  pitComplete: boolean;
  /** Compound selected by the player (null when no pit in progress) */
  pendingCompound: TireCompound | null;
}

export default function PitDecisionPanel({
  driver,
  lapsRemaining,
  safetyCar,
  pitPending,
  pitComplete,
  pendingCompound,
}: Props) {
  if (!driver) return null;

  const showPitExec = (pitPending || pitComplete) && pendingCompound !== null;

  return (
    <div className="flex flex-col gap-3">
      {/* ── Safety Car opportunity banner ─────────────────────────────── */}
      <AnimatePresence>
        {safetyCar && (
          <motion.div
            key="sc-opportunity"
            initial={{ opacity: 0, y: -8 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            transition={{ duration: 0.3 }}
            className="rounded-xl border border-green-500/35 p-4"
            style={{ backgroundColor: "rgba(34,197,94,0.07)" }}
          >
            <div className="flex items-center gap-3">
              <motion.span
                className="text-green-400 text-lg shrink-0"
                animate={{ opacity: [1, 0.5, 1] }}
                transition={{ repeat: Infinity, duration: 1.2 }}
              >
                🟢
              </motion.span>
              <div>
                <p className="font-mono font-black text-xs text-green-400 uppercase tracking-widest">
                  Safety Car — Free Pit Stop Window
                </p>
                <p className="font-mono text-[10px] text-white/40 mt-0.5">
                  Pit now to minimise time loss
                </p>
              </div>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── Pit Stop Execution (in-progress + completion flash) ─────────── */}
      {showPitExec && (
        <PitStopExecution
          compound={pendingCompound!}
          stopNumber={driver.pitStops + (pitComplete ? 0 : 1)}
          pitPending={pitPending}
          pitComplete={pitComplete}
        />
      )}

      {/* ── Strategy Analyzer ─────────────────────────────────────────── */}
      <StrategyAnalyzer driver={driver} lapsRemaining={lapsRemaining} />
    </div>
  );
}
