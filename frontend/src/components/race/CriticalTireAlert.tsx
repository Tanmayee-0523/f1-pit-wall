"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import type { DriverRaceState } from "./types/race";

// Mirrors the Python COMPOUND_CLIFF_LAP constants
const CLIFF_LAP: Record<string, number> = {
  SOFT:         18,
  MEDIUM:       28,
  HARD:         40,
  INTERMEDIATE: 22,
  WET:          30,
};

interface Props {
  driver: DriverRaceState | null;
  currentLap: number;
  /** Alert is suppressed until this lap number (set by "Stay Out") */
  suppressedUntilLap: number;
  /** User clicked BOX in the alert */
  onBox: () => void;
  /** User clicked STAY OUT (or timer expired) — parent advances suppressedUntilLap */
  onStayOut: () => void;
}

export default function CriticalTireAlert({
  driver,
  currentLap,
  suppressedUntilLap,
  onBox,
  onStayOut,
}: Props) {
  const [mounted, setMounted] = useState(false);
  const [countdown, setCountdown] = useState(3);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  // Stable refs to avoid stale-closure bugs inside the interval callback
  const onStayOutRef = useRef(onStayOut);
  useEffect(() => { onStayOutRef.current = onStayOut; }, [onStayOut]);

  useEffect(() => setMounted(true), []);

  // Derived: should we show the alert?
  const cliff = driver ? (CLIFF_LAP[driver.tireCompound] ?? 28) : 0;
  const isCritical =
    driver !== null &&
    (driver.tireHealth <= 0.25 || driver.tireAge >= cliff);
  const show = isCritical && currentLap >= suppressedUntilLap;

  // Start / reset the 3-second countdown when visibility changes
  useEffect(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!show) {
      setCountdown(3);
      return;
    }

    setCountdown(3);
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          // Defer the parent setState call — calling it directly inside a
          // state-updater function triggers React 18's "setState during render" warning.
          setTimeout(() => onStayOutRef.current(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [show]); // restart only when show toggles

  if (!mounted) return null;

  const banner = (
    <AnimatePresence>
      {show && (
        <motion.div
          key="crit-alert"
          initial={{ y: -72, opacity: 0 }}
          animate={{ y: 0, opacity: 1 }}
          exit={{ y: -72, opacity: 0 }}
          transition={{ type: "spring", damping: 26, stiffness: 300 }}
          className="fixed top-14 left-0 right-0 z-40 flex justify-center px-4 pointer-events-none"
        >
          <motion.div
            className="pointer-events-auto w-full max-w-2xl rounded-xl border border-f1-red/40 overflow-hidden"
            style={{ background: "rgba(10,10,10,0.92)", backdropFilter: "blur(14px)" }}
            animate={{
              boxShadow: [
                "0 0 0px rgba(232,0,45,0)",
                "0 0 24px rgba(232,0,45,0.4)",
                "0 0 0px rgba(232,0,45,0)",
              ],
            }}
            transition={{ repeat: Infinity, duration: 1.2 }}
          >
            {/* Red accent stripe */}
            <div className="h-0.5 bg-f1-red w-full" />

            <div className="flex items-center justify-between px-5 py-3 gap-4">
              {/* Left: icon + text */}
              <div className="flex items-center gap-3 min-w-0">
                <motion.span
                  className="text-f1-red text-lg shrink-0"
                  animate={{ opacity: [1, 0.25, 1] }}
                  transition={{ repeat: Infinity, duration: 0.55 }}
                >
                  ⚠
                </motion.span>
                <div className="min-w-0">
                  <p className="font-mono font-black text-sm text-white uppercase tracking-widest truncate">
                    Critical Tire Window
                  </p>
                  <p className="font-mono text-[10px] text-white/40">
                    Box or stay out?
                  </p>
                </div>
              </div>

              {/* Center: countdown digit */}
              <motion.span
                key={countdown}
                initial={{ scale: 1.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ duration: 0.3 }}
                className="font-mono font-black tabular-nums leading-none shrink-0"
                style={{
                  fontSize: "2.25rem",
                  color: countdown <= 1 ? "#E8002D" : countdown === 2 ? "#F5A623" : "#FFFFFF",
                }}
              >
                {countdown}
              </motion.span>

              {/* Right: action buttons */}
              <div className="flex items-center gap-2 shrink-0">
                <motion.button
                  onClick={onBox}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  className="font-mono font-black text-[10px] px-4 py-2 rounded-lg bg-f1-red text-white uppercase tracking-widest"
                >
                  BOX
                </motion.button>
                <motion.button
                  onClick={onStayOut}
                  whileHover={{ scale: 1.06 }}
                  whileTap={{ scale: 0.94 }}
                  className="font-mono text-[10px] px-4 py-2 rounded-lg border border-white/20 text-white/55 uppercase tracking-widest hover:border-white/40 hover:text-white/85 transition-colors"
                >
                  STAY OUT
                </motion.button>
              </div>
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(banner, document.body);
}
