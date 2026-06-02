"use client";

import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";

// ── types ─────────────────────────────────────────────────────────────────────

export type WeatherTransition = "damp" | "wet" | null;

interface Props {
  /** Which transition to display — null = hidden */
  transition: WeatherTransition;
  /** Called when the alert should be closed (auto after 5 s for "damp") */
  onDismiss: () => void;
  /** Called when player clicks BOX NOW (wet alert only) */
  onBox: () => void;
}

// ── per-variant config ────────────────────────────────────────────────────────

const CONFIG = {
  damp: {
    icon:        "🌧",
    title:       "RAIN DETECTED",
    body:        "Consider pitting for Intermediates",
    borderColor: "rgba(57,181,74,0.55)",
    bgColor:     "rgba(57,181,74,0.08)",
    accentColor: "#39B54A",
    autoDismiss: 5,          // seconds; 0 = no auto-dismiss
    showBoxBtn:  false,
  },
  wet: {
    icon:        "⛈",
    title:       "HEAVY RAIN",
    body:        "Box for Wet tyres immediately",
    borderColor: "rgba(0,103,255,0.65)",
    bgColor:     "rgba(0,103,255,0.10)",
    accentColor: "#0067FF",
    autoDismiss: 0,
    showBoxBtn:  true,
  },
} as const;

// ── component ─────────────────────────────────────────────────────────────────

export default function WeatherTransitionAlert({ transition, onDismiss, onBox }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);

  // Countdown for auto-dismiss (DAMP alert only)
  const [countdown, setCountdown] = useState(5);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onDismissRef = useRef(onDismiss);
  useEffect(() => { onDismissRef.current = onDismiss; }, [onDismiss]);

  useEffect(() => {
    if (timerRef.current) {
      clearInterval(timerRef.current);
      timerRef.current = null;
    }

    if (!transition) {
      setCountdown(5);
      return;
    }

    const cfg = CONFIG[transition];
    if (cfg.autoDismiss === 0) return; // WET alert: no auto-dismiss

    setCountdown(cfg.autoDismiss);
    timerRef.current = setInterval(() => {
      setCountdown((prev) => {
        if (prev <= 1) {
          clearInterval(timerRef.current!);
          timerRef.current = null;
          setTimeout(() => onDismissRef.current(), 0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, [transition]);

  if (!mounted) return null;

  const cfg = transition ? CONFIG[transition] : null;

  const content = (
    <AnimatePresence>
      {transition && cfg && (
        <motion.div
          key={`weather-alert-${transition}`}
          initial={{ x: 80, opacity: 0 }}
          animate={{ x: 0, opacity: 1 }}
          exit={{ x: 80, opacity: 0 }}
          transition={{ type: "spring", damping: 28, stiffness: 300 }}
          className="fixed bottom-6 right-6 z-50 w-72"
        >
          <div
            className="rounded-xl border overflow-hidden"
            style={{
              borderColor: cfg.borderColor,
              backgroundColor: cfg.bgColor,
              backdropFilter: "blur(12px)",
              background: `linear-gradient(135deg, rgba(10,10,10,0.90) 0%, rgba(10,10,10,0.85) 100%)`,
              boxShadow: `0 0 32px ${cfg.bgColor}`,
            }}
          >
            {/* top accent bar */}
            <div className="h-[2px] w-full" style={{ backgroundColor: cfg.accentColor }} />

            <div className="p-4 flex flex-col gap-3">
              {/* header row */}
              <div className="flex items-center gap-3">
                <motion.span
                  className="text-xl shrink-0"
                  animate={transition === "wet" ? { opacity: [1, 0.3, 1] } : {}}
                  transition={{ repeat: Infinity, duration: 0.7 }}
                >
                  {cfg.icon}
                </motion.span>
                <div className="flex-1 min-w-0">
                  <p
                    className="font-mono font-black text-sm uppercase tracking-widest leading-tight"
                    style={{ color: cfg.accentColor }}
                  >
                    {cfg.title}
                  </p>
                  <p className="font-mono text-[10px] text-white/50 mt-0.5">
                    {cfg.body}
                  </p>
                </div>

                {/* countdown badge or close button */}
                {cfg.autoDismiss > 0 ? (
                  <span
                    className="font-mono font-black text-lg tabular-nums shrink-0 w-6 text-center"
                    style={{ color: cfg.accentColor }}
                  >
                    {countdown}
                  </span>
                ) : (
                  <button
                    onClick={onDismiss}
                    className="font-mono text-[10px] text-white/25 hover:text-white/60 transition-colors shrink-0 leading-none"
                  >
                    ✕
                  </button>
                )}
              </div>

              {/* action row — wet alert only */}
              {cfg.showBoxBtn && (
                <div className="flex gap-2">
                  <motion.button
                    onClick={onBox}
                    whileHover={{ scale: 1.04 }}
                    whileTap={{ scale: 0.96 }}
                    className="flex-1 py-2 rounded-lg font-mono font-black text-[10px] uppercase tracking-widest text-white"
                    style={{ backgroundColor: cfg.accentColor }}
                  >
                    BOX NOW
                  </motion.button>
                  <button
                    onClick={onDismiss}
                    className="flex-1 py-2 rounded-lg font-mono text-[10px] uppercase tracking-widest border text-white/40 hover:text-white/70 transition-colors"
                    style={{ borderColor: "rgba(255,255,255,0.10)" }}
                  >
                    STAY OUT
                  </button>
                </div>
              )}
            </div>
          </div>
        </motion.div>
      )}
    </AnimatePresence>
  );

  return createPortal(content, document.body);
}
