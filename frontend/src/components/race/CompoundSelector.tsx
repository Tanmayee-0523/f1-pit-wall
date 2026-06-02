"use client";

import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { motion, AnimatePresence } from "framer-motion";
import type { TireCompound } from "./types/race";

// ── Compound metadata ──────────────────────────────────────────────────────

interface CompoundMeta {
  color: string;
  textColor: string;
  laps: string;
  desc: string;
}

const COMPOUNDS: TireCompound[] = ["SOFT", "MEDIUM", "HARD", "INTERMEDIATE", "WET"];

const COMPOUND_META: Record<TireCompound, CompoundMeta> = {
  SOFT:         { color: "#E8002D", textColor: "#fff",  laps: "15–20", desc: "Maximum grip, fastest pace" },
  MEDIUM:       { color: "#FFD700", textColor: "#111",  laps: "25–32", desc: "Balanced performance" },
  HARD:         { color: "#EEEEEE", textColor: "#111",  laps: "35–45", desc: "Most durable, lower pace" },
  INTERMEDIATE: { color: "#39B54A", textColor: "#fff",  laps: "20–30", desc: "Wet / damp conditions" },
  WET:          { color: "#0067FF", textColor: "#fff",  laps: "15–25", desc: "Heavy rain only" },
};

// ── Weather rules ──────────────────────────────────────────────────────────

type WeatherState = "DRY" | "DAMP" | "WET";

/** Returns "ok" | "recommended" | "risky" for a compound — nothing is ever blocked */
function compoundStatus(
  compound: TireCompound,
  weather: WeatherState,
): "ok" | "recommended" | "risky" {
  const isSlick   = compound === "SOFT" || compound === "MEDIUM" || compound === "HARD";
  const isInter   = compound === "INTERMEDIATE";
  const isFullWet = compound === "WET";

  if (weather === "DAMP") {
    if (isInter)   return "recommended";
    if (isFullWet) return "risky";   // too much rubber on drying track
    return "risky";                  // slicks are uncomfortable but player's call
  }
  if (weather === "WET") {
    if (isFullWet) return "recommended";
    if (isInter)   return "ok";
    return "risky";                  // slicks in rain — player's risk to take
  }
  // DRY — all compounds valid, wet-weather tyres just noted as suboptimal
  if (isInter || isFullWet) return "risky";
  return "ok";
}

const STATUS_LABEL: Record<string, string> = {
  recommended: "RECOMMENDED",
  ok:          "",
  risky:       "RISKY",
};

// ── Props ──────────────────────────────────────────────────────────────────

interface Props {
  open: boolean;
  weather: string;
  /** The compound currently fitted — cannot be selected again */
  currentCompound: TireCompound | null;
  onSelect: (compound: TireCompound) => void;
  onCancel: () => void;
}

// ── Component ──────────────────────────────────────────────────────────────

export default function CompoundSelector({ open, weather, currentCompound, onSelect, onCancel }: Props) {
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  if (!mounted) return null;

  const w = (weather as WeatherState) ?? "DRY";
  const isRaining = w === "WET" || w === "DAMP";

  const modal = (
    <AnimatePresence>
      {open && (
        <>
          {/* ── Backdrop ───────────────────────────────────────────────── */}
          <motion.div
            key="cs-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50"
            style={{ backgroundColor: "rgba(0,0,0,0.75)", backdropFilter: "blur(4px)" }}
            onClick={onCancel}
          />

          {/* ── Slide-up panel ─────────────────────────────────────────── */}
          <motion.div
            key="cs-panel"
            initial={{ y: "100%", opacity: 0 }}
            animate={{ y: 0, opacity: 1 }}
            exit={{ y: "100%", opacity: 0 }}
            transition={{ type: "spring", damping: 32, stiffness: 320 }}
            className="fixed bottom-0 left-0 right-0 z-50 p-4 pointer-events-none"
          >
            <div className="pointer-events-auto max-w-2xl mx-auto glass rounded-2xl p-6 border border-white/10">
              {/* Header */}
              <div className="flex items-center justify-between mb-2">
                <div>
                  <p className="label-caps mb-1">Pit Stop</p>
                  <h2 className="font-mono font-black text-xl uppercase tracking-widest text-white">
                    Select Compound
                  </h2>
                </div>
                <button
                  onClick={onCancel}
                  className="font-mono text-[10px] uppercase tracking-widest text-white/40 hover:text-white/80 border border-white/10 hover:border-white/30 px-3 py-2 rounded-lg transition-colors"
                >
                  Cancel
                </button>
              </div>

              {/* Weather hint */}
              {isRaining && (
                <p className="font-mono text-[10px] mb-4 px-1"
                   style={{ color: w === "WET" ? "#0067FF" : "#39B54A" }}>
                  {w === "WET"
                    ? "⛈ Heavy rain — full wet tires strongly recommended"
                    : "🌦 Damp track — intermediates are the optimal choice"}
                </p>
              )}

              {/* Compound grid */}
              <div className="grid grid-cols-5 gap-3">
                {COMPOUNDS.map((compound) => {
                  const meta      = COMPOUND_META[compound];
                  const status    = compoundStatus(compound, w);
                  const isCurrent = compound === currentCompound;
                  const isRec     = status === "recommended" && !isCurrent;
                  const isRisky   = status === "risky" && !isCurrent;

                  const borderColor = isCurrent
                    ? "rgba(255,255,255,0.18)"
                    : isRec
                    ? meta.color
                    : `${meta.color}55`;

                  const bgColor = isCurrent
                    ? "rgba(255,255,255,0.05)"
                    : isRec
                    ? `${meta.color}33`
                    : `${meta.color}1A`;

                  return (
                    <motion.button
                      key={compound}
                      onClick={() => !isCurrent && onSelect(compound)}
                      disabled={isCurrent}
                      whileHover={!isCurrent ? { scale: 1.06, y: -3 } : {}}
                      whileTap={!isCurrent ? { scale: 0.94 } : {}}
                      className="flex flex-col items-center gap-2 p-3 rounded-xl border transition-all duration-150 relative"
                      style={{
                        backgroundColor: bgColor,
                        borderColor,
                        opacity: isCurrent ? 0.45 : 1,
                        cursor: isCurrent ? "not-allowed" : "pointer",
                      }}
                    >
                      {/* Recommended star */}
                      {isRec && (
                        <span className="absolute top-1 right-1 text-[8px]" style={{ color: meta.color }}>
                          ★
                        </span>
                      )}

                      {/* ON CAR indicator */}
                      {isCurrent && (
                        <span className="absolute top-1 right-1 font-mono text-[7px] text-white/50 uppercase tracking-widest">
                          ON
                        </span>
                      )}

                      {/* Compound dot */}
                      <div
                        className="w-9 h-9 rounded-full flex items-center justify-center font-mono font-black text-sm"
                        style={{
                          backgroundColor: isCurrent ? "rgba(255,255,255,0.08)" : meta.color,
                          color: isCurrent ? "rgba(255,255,255,0.3)" : meta.textColor,
                        }}
                      >
                        {compound[0]}
                      </div>

                      <span className="font-mono font-bold text-[10px] uppercase tracking-wide text-white/90 text-center">
                        {compound}
                      </span>

                      <span className="font-mono text-[9px] text-white/40 text-center">
                        ~{meta.laps} laps
                      </span>

                      {/* Status / "ON CAR" badge */}
                      {isCurrent ? (
                        <span className="font-mono text-[8px] text-white/35 text-center leading-tight">
                          currently fitted
                        </span>
                      ) : STATUS_LABEL[status] ? (
                        <span
                          className="font-mono text-[8px] font-bold text-center leading-tight px-1 rounded"
                          style={{
                            color: isRec
                              ? meta.color
                              : isRisky
                              ? "#F5A623"
                              : "rgba(255,255,255,0.3)",
                          }}
                        >
                          {STATUS_LABEL[status]}
                        </span>
                      ) : (
                        <span className="font-mono text-[8px] text-white/25 text-center leading-tight">
                          {meta.desc}
                        </span>
                      )}
                    </motion.button>
                  );
                })}
              </div>
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );

  return createPortal(modal, document.body);
}
