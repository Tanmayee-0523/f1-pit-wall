"use client";

import { useEffect, useRef, useState } from "react";
import { motion } from "framer-motion";
import type { DriverRaceState } from "./types/race";

// ─── constants ────────────────────────────────────────────────────────────────

/** Must match backend LAP_INTERVAL_MS in simulation_engine.py */
const LAP_INTERVAL_MS = 8000;

/** Sector boundary fractions (fraction of total lap distance) */
const S1_END = 0.32;
const S2_END = 0.67;

// ─── Generic F1-style circuit path (viewBox 0 0 160 130) ─────────────────────
// Clockwise from S/F line at bottom-right:
//  main straight → top hairpin → top straight → chicane → left hairpin → back straight → S/F
const TRACK_D =
  "M 130 85 L 130 32" +
  " Q 130 16 115 16" +
  " L 90 16" +
  " Q 80 16 76 28 Q 72 40 80 48" +
  " L 90 58" +
  " Q 96 66 90 74 Q 84 82 75 80" +
  " L 62 76" +
  " Q 50 74 46 86 Q 42 98 52 106 Q 62 114 74 110" +
  " L 108 96" +
  " Q 120 90 130 85";

// ─── helpers ──────────────────────────────────────────────────────────────────

function fmtLap(s: number): string {
  if (s < 0.001) return "0:00.000";
  const m = Math.floor(s / 60);
  const sec = (s % 60).toFixed(3).padStart(6, "0");
  return `${m}:${sec}`;
}

function fmtSector(s: number): string {
  return s > 0.001 ? s.toFixed(3) : "—";
}

// ─── TrackMap ─────────────────────────────────────────────────────────────────

function TrackMap({
  progress,
  teamColor,
}: {
  progress: number;
  teamColor: string;
}) {
  const pathRef = useRef<SVGPathElement>(null);
  const totalRef = useRef(0);
  const [dotPos, setDotPos] = useState<[number, number] | null>(null);
  const [sMarkers, setSMarkers] = useState<Array<[number, number]>>([]);

  // Compute total length + sector marker positions once on mount
  useEffect(() => {
    if (!pathRef.current) return;
    const len = pathRef.current.getTotalLength();
    totalRef.current = len;
    const pts = [S1_END, S2_END].map<[number, number]>((f) => {
      const p = pathRef.current!.getPointAtLength(f * len);
      return [p.x, p.y];
    });
    setSMarkers(pts);
  }, []);

  // Move dot along path
  useEffect(() => {
    if (!pathRef.current || totalRef.current === 0) return;
    const pt = pathRef.current.getPointAtLength(
      Math.min(progress, 0.9999) * totalRef.current
    );
    setDotPos([pt.x, pt.y]);
  }, [progress]);

  return (
    <svg viewBox="0 0 160 130" className="w-full h-full">
      {/* Road surface — wide translucent background stroke */}
      <path
        d={TRACK_D}
        fill="none"
        stroke="rgba(255,255,255,0.06)"
        strokeWidth="9"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {/* Centre line — reference path used for length calculations */}
      <path
        ref={pathRef}
        d={TRACK_D}
        fill="none"
        stroke="rgba(255,255,255,0.18)"
        strokeWidth="2.5"
        strokeLinejoin="round"
        strokeLinecap="round"
      />

      {/* S/F line — perpendicular to the vertical main straight */}
      <line
        x1="126" y1="85"
        x2="134" y2="85"
        stroke="rgba(255,255,255,0.5)"
        strokeWidth="1.5"
        strokeLinecap="round"
      />

      {/* Sector boundary dots */}
      {sMarkers.map(([x, y], i) => (
        <circle
          key={i}
          cx={x}
          cy={y}
          r="2.5"
          fill="rgba(255,255,255,0.18)"
        />
      ))}

      {/* Driver position dot */}
      {dotPos && (
        <>
          {/* Glow halo */}
          <circle
            cx={dotPos[0]}
            cy={dotPos[1]}
            r="6"
            fill={teamColor}
            opacity="0.22"
          />
          {/* Solid dot */}
          <circle
            cx={dotPos[0]}
            cy={dotPos[1]}
            r="3.5"
            fill={teamColor}
          />
        </>
      )}
    </svg>
  );
}

// ─── LiveLapTiming ────────────────────────────────────────────────────────────

interface Props {
  driver: DriverRaceState | null;
  currentLap: number;
  totalLaps: number;
  pitPending?: boolean;
}

type SectorState = "done" | "active" | "pending";

const SECTOR_COLOR: Record<SectorState, string> = {
  done:    "#00FF88",
  active:  "#FFD700",
  pending: "rgba(255,255,255,0.15)",
};

export default function LiveLapTiming({ driver, currentLap, totalLaps, pitPending = false }: Props) {
  const lapStartRef = useRef(Date.now());
  const prevLapRef  = useRef(currentLap);
  const [elapsedMs, setElapsedMs] = useState(0);

  // Reset timer whenever lap number advances
  useEffect(() => {
    if (currentLap > 0 && currentLap !== prevLapRef.current) {
      prevLapRef.current  = currentLap;
      lapStartRef.current = Date.now();
      setElapsedMs(0);
    }
  }, [currentLap]);

  // 20 fps interval — paused while in the pit lane
  useEffect(() => {
    if (pitPending) return; // freeze the clock during a pit stop
    const id = setInterval(() => {
      setElapsedMs(Date.now() - lapStartRef.current);
    }, 50);
    return () => clearInterval(id);
  }, [pitPending]);

  if (!driver) return null;

  const estLap    = Math.max(driver.lastLapTime, 60);
  const progress  = Math.min(elapsedMs / LAP_INTERVAL_MS, 0.9999);
  const lapTime   = progress * estLap;
  const teamColor = driver.teamColor || "#E8002D";

  // Derive sector state + times purely from progress (no extra state needed)
  function sector(start: number, end: number) {
    const span = end - start;
    if (progress >= end) {
      return { state: "done"  as SectorState, time: span * estLap,                  pct: 100 };
    }
    if (progress >= start) {
      const within = (progress - start) / span;
      return { state: "active" as SectorState, time: (progress - start) * estLap,  pct: within * 100 };
    }
    return   { state: "pending" as SectorState, time: 0,                            pct: 0 };
  }

  const sectors = [
    sector(0,      S1_END),
    sector(S1_END, S2_END),
    sector(S2_END, 1.0),
  ];

  const racePct = Math.round((currentLap / Math.max(totalLaps, 1)) * 100);

  return (
    <div className="glass rounded-xl p-5 flex flex-col gap-4">

      {/* ── Header ────────────────────────────────────────────────────── */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="w-1 h-4 bg-f1-red rounded-full" />
          <span className="label-caps">Live Timing</span>
        </div>
        <span className="font-mono text-[10px] text-white/30 uppercase tracking-widest tabular-nums">
          LAP {currentLap}&thinsp;/&thinsp;{totalLaps}
        </span>
      </div>

      {/* ── Track map + lap timer + sectors ───────────────────────────── */}
      <div className="flex gap-4 items-start">

        {/* Track map */}
        <div
          className="shrink-0 rounded-lg overflow-hidden"
          style={{
            width: 126,
            height: 100,
            background: "rgba(255,255,255,0.025)",
            padding: 6,
          }}
        >
          <TrackMap progress={progress} teamColor={teamColor} />
        </div>

        {/* Right column */}
        {pitPending ? (
          /* ── Pit-stop state ─────────────────────────────────────────── */
          <div className="flex-1 flex flex-col justify-between" style={{ height: 100 }}>
            <div>
              <p className="label-caps mb-1">Current Lap</p>
              <motion.p
                className="font-mono font-black tabular-nums leading-none uppercase tracking-widest"
                style={{ fontSize: "1.1rem", color: "#E8002D" }}
                animate={{ opacity: [1, 0.45, 1] }}
                transition={{ repeat: Infinity, duration: 0.9 }}
              >
                PIT STOP
              </motion.p>
              <p className="font-mono text-[10px] text-white/30 mt-1 tracking-widest uppercase">
                Changing tyres…
              </p>
            </div>

            {/* Frozen sector bars */}
            <div className="flex flex-col gap-[5px]">
              {sectors.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  <span
                    className="font-mono text-[9px] font-bold w-4 shrink-0 tabular-nums"
                    style={{ color: "rgba(255,255,255,0.18)" }}
                  >
                    S{i + 1}
                  </span>
                  <div className="flex-1 h-[2px] rounded-full overflow-hidden bg-white/[0.07]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width:           `${s.pct}%`,
                        backgroundColor: "rgba(232,0,45,0.35)",
                      }}
                    />
                  </div>
                  <span
                    className="font-mono text-[10px] tabular-nums shrink-0 text-right"
                    style={{ minWidth: 42, color: "rgba(255,255,255,0.2)" }}
                  >
                    {s.state !== "pending" ? fmtSector(s.time) : "—"}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : (
          /* ── Normal timing state ────────────────────────────────────── */
          <div className="flex-1 flex flex-col justify-between" style={{ height: 100 }}>

            {/* Live lap timer */}
            <div>
              <p className="label-caps mb-0.5">Current Lap</p>
              <p
                className="font-mono font-black tabular-nums leading-none text-white"
                style={{ fontSize: "1.5rem" }}
              >
                {fmtLap(lapTime)}
              </p>
            </div>

            {/* Sector rows */}
            <div className="flex flex-col gap-[5px]">
              {sectors.map((s, i) => (
                <div key={i} className="flex items-center gap-2">
                  {/* Label */}
                  <span
                    className="font-mono text-[9px] font-bold w-4 shrink-0 tabular-nums"
                    style={{ color: SECTOR_COLOR[s.state] }}
                  >
                    S{i + 1}
                  </span>

                  {/* Progress bar */}
                  <div className="flex-1 h-[2px] rounded-full overflow-hidden bg-white/[0.07]">
                    <div
                      className="h-full rounded-full"
                      style={{
                        width:           `${s.pct}%`,
                        backgroundColor: SECTOR_COLOR[s.state],
                        transition:      "width 80ms linear",
                      }}
                    />
                  </div>

                  {/* Time */}
                  <span
                    className="font-mono text-[10px] tabular-nums shrink-0 text-right"
                    style={{
                      minWidth: 42,
                      color:
                        s.state === "done"
                          ? SECTOR_COLOR.done
                          : s.state === "active"
                          ? "rgba(255,255,255,0.65)"
                          : "rgba(255,255,255,0.2)",
                    }}
                  >
                    {s.state === "pending" ? "—" : fmtSector(s.time)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* ── Race distance bar ─────────────────────────────────────────── */}
      <div>
        <div className="flex items-center justify-between mb-1">
          <span className="label-caps">Race Distance</span>
          <span className="font-mono text-[10px] text-white/40 tabular-nums">
            {racePct}%
          </span>
        </div>
        <div className="h-[3px] w-full bg-white/[0.06] rounded-full overflow-hidden">
          <motion.div
            className="h-full rounded-full"
            style={{ backgroundColor: teamColor, opacity: 0.6 }}
            animate={{ width: `${racePct}%` }}
            transition={{ duration: 0.8, ease: "easeOut" }}
          />
        </div>
      </div>

    </div>
  );
}
