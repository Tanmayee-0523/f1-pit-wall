"use client";

import { useEffect, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import type { RaceBroadcast, ConnectionStatus } from "./types/race";

const STATUS_COLOR: Record<ConnectionStatus, string> = {
  connecting: "#F5A623",
  loading:    "#F5A623",
  connected:  "#00FF88",
  paused:     "#F5A623",
  disconnected: "#666",
  error:      "#E8002D",
};

const STATUS_LABEL: Record<ConnectionStatus, string> = {
  connecting:   "CONNECTING",
  loading:      "LOADING",
  connected:    "LIVE",
  paused:       "PAUSED",
  disconnected: "OFFLINE",
  error:        "ERROR",
};

function useRaceTimer(running: boolean) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!running) return;
    const id = setInterval(() => setSeconds((s) => s + 1), 1000);
    return () => clearInterval(id);
  }, [running]);
  const m = Math.floor(seconds / 60).toString().padStart(2, "0");
  const s = (seconds % 60).toString().padStart(2, "0");
  return `${m}:${s}`;
}

interface Props {
  broadcast: RaceBroadcast | null;
  circuit: string;
  status: ConnectionStatus;
  onPause: () => void;
  onResume: () => void;
}

export default function RaceInfoBar({ broadcast, circuit, status, onPause, onResume }: Props) {
  const timer = useRaceTimer(status === "connected");
  const isLive = status === "connected";
  const isPaused = status === "paused";

  const lap = broadcast?.lap ?? 0;
  const totalLaps = broadcast?.totalLaps ?? 0;

  return (
    <div className="relative z-20">
      {/* Red accent stripe */}
      <div className="h-0.5 bg-f1-red w-full" />

      <div className="h-12 glass flex items-center justify-between px-4 border-b border-white/[0.06]">
        {/* Left: branding + circuit */}
        <div className="flex items-center gap-4">
          <div className="flex items-center gap-2">
            <div className="w-1.5 h-5 bg-f1-red rounded-sm" />
            <span className="font-mono font-black text-sm tracking-[0.1em] uppercase text-white">
              F1 Pit Wall
            </span>
          </div>
          <div className="h-4 w-px bg-white/20" />
          <span className="font-mono text-xs text-white/50 uppercase tracking-widest truncate max-w-[180px]">
            {circuit || "—"}
          </span>
        </div>

        {/* Center: lap counter + timer */}
        <div className="flex items-center gap-6">
          {/* Safety car banner */}
          <AnimatePresence>
            {broadcast?.safetyCar && (
              <motion.div
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex items-center gap-2 px-3 py-1 rounded bg-yellow-500/20 border border-yellow-500/50 font-mono text-yellow-400 text-[10px] font-bold tracking-widest uppercase"
              >
                <span>⚠ Safety Car</span>
                {(broadcast.scLapsRemaining ?? 0) > 0 && (
                  <span className="text-yellow-300/70">
                    +{broadcast.scLapsRemaining}
                  </span>
                )}
              </motion.div>
            )}
          </AnimatePresence>

          {/* Rain / Damp banner */}
          <AnimatePresence>
            {broadcast?.weather === "WET" && (
              <motion.div
                key="rain-banner"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex items-center gap-2 px-3 py-1 rounded font-mono text-[10px] font-bold tracking-widest uppercase"
                style={{
                  backgroundColor: "rgba(0,103,255,0.15)",
                  border: "1px solid rgba(0,103,255,0.45)",
                  color: "#6fa8ff",
                }}
              >
                <motion.span
                  animate={{ opacity: [1, 0.4, 1] }}
                  transition={{ repeat: Infinity, duration: 1.0 }}
                >
                  ⛈
                </motion.span>
                <span>RAIN</span>
                {(broadcast.rainLapsRemaining ?? 0) > 0 && (
                  <span style={{ color: "rgba(111,168,255,0.6)" }}>
                    +{broadcast.rainLapsRemaining}
                  </span>
                )}
              </motion.div>
            )}
            {broadcast?.weather === "DAMP" && (
              <motion.div
                key="damp-banner"
                initial={{ opacity: 0, scale: 0.9 }}
                animate={{ opacity: 1, scale: 1 }}
                exit={{ opacity: 0, scale: 0.9 }}
                className="flex items-center gap-2 px-3 py-1 rounded font-mono text-[10px] font-bold tracking-widest uppercase"
                style={{
                  backgroundColor: "rgba(57,181,74,0.12)",
                  border: "1px solid rgba(57,181,74,0.35)",
                  color: "#39B54A",
                }}
              >
                <span>🌦 DAMP TRACK</span>
              </motion.div>
            )}
          </AnimatePresence>

          <div className="flex items-center gap-1 font-mono">
            <span className="text-white/40 text-xs">LAP</span>
            <motion.span
              key={lap}
              initial={{ opacity: 0, y: -4 }}
              animate={{ opacity: 1, y: 0 }}
              className="text-white font-black text-lg tabular-nums"
            >
              {lap}
            </motion.span>
            <span className="text-white/30 text-sm">/{totalLaps}</span>
          </div>

          <div className="font-mono text-sm text-white/50 tabular-nums">{timer}</div>
        </div>

        {/* Right: weather + status + pause */}
        <div className="flex items-center gap-4">
          {broadcast && (
            <div className="flex items-center gap-2">
              <span className="font-mono text-[10px] text-white/40 uppercase tracking-widest">
                {broadcast.weather}
              </span>
              <span className="font-mono text-[10px] text-white/25 tabular-nums">
                {broadcast.trackTemp.toFixed(1)}°C
              </span>
            </div>
          )}

          {/* Pause / Resume button */}
          <button
            onClick={isPaused ? onResume : onPause}
            className="font-mono text-[10px] px-3 py-1.5 rounded border border-white/10 text-white/50 hover:border-white/30 hover:text-white/80 uppercase tracking-wider transition-colors"
          >
            {isPaused ? "▶ Resume" : "⏸ Pause"}
          </button>

          {/* Connection dot */}
          <div className="flex items-center gap-1.5">
            <span
              className="w-1.5 h-1.5 rounded-full"
              style={{
                backgroundColor: STATUS_COLOR[status],
                boxShadow: isLive ? `0 0 6px ${STATUS_COLOR[status]}` : "none",
                animation: isLive ? "pulse 1.5s ease-in-out infinite" : "none",
              }}
            />
            <span className="font-mono text-[10px] tracking-widest" style={{ color: STATUS_COLOR[status] }}>
              {STATUS_LABEL[status]}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
