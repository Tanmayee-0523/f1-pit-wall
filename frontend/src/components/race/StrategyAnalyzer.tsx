"use client";

import { motion } from "framer-motion";
import type { DriverRaceState } from "./types/race";

// ── Analysis helpers ───────────────────────────────────────────────────────

type Verdict = "GAIN" | "NEUTRAL" | "LOSS" | "VIABLE" | "RISKY";

interface StrategyCard {
  title: string;
  subtitle: string;
  verdict: Verdict;
  verdictLabel: string;
  detail: string;
}

const VERDICT_COLOR: Record<Verdict, string> = {
  GAIN:    "#00FF88",
  NEUTRAL: "#F5A623",
  LOSS:    "#E8002D",
  VIABLE:  "#00FF88",
  RISKY:   "#E8002D",
};

function undercutCard(driver: DriverRaceState): StrategyCard {
  const canUndercut =
    driver.gapAhead !== null &&
    driver.gapAhead < 3.0 &&
    driver.tireAge > 20;

  let detail: string;
  if (driver.position === 1) {
    detail = "Leading — no one to undercut";
  } else if (driver.gapAhead === null) {
    detail = "Gap data unavailable";
  } else if (driver.tireAge <= 20) {
    detail = `Tires too fresh (${driver.tireAge} laps)`;
  } else if (driver.gapAhead >= 3.0) {
    detail = `${driver.gapAhead.toFixed(1)} s gap — too large`;
  } else {
    detail = `${driver.gapAhead.toFixed(1)} s gap — window open`;
  }

  return {
    title: "UNDERCUT",
    subtitle: "Pit now, build gap on fresh rubber",
    verdict: canUndercut ? "GAIN" : "NEUTRAL",
    verdictLabel: canUndercut ? "+1 POS" : "NEUTRAL",
    detail,
  };
}

function overcutCard(driver: DriverRaceState): StrategyCard {
  const viable = driver.tireHealth > 0.4;
  const pct = Math.round(driver.tireHealth * 100);

  return {
    title: "OVERCUT",
    subtitle: "Stay out, hope rival pits first",
    verdict: viable ? "VIABLE" : "RISKY",
    verdictLabel: viable ? "VIABLE" : "RISKY",
    detail: viable
      ? `${pct}% health — tires holding`
      : `${pct}% health — degrading fast`,
  };
}

// ── Component ──────────────────────────────────────────────────────────────

interface Props {
  driver: DriverRaceState | null;
  lapsRemaining: number;
}

export default function StrategyAnalyzer({ driver, lapsRemaining }: Props) {
  if (!driver) return null;

  const cards = [undercutCard(driver), overcutCard(driver)];

  return (
    <div className="glass rounded-xl p-4 flex flex-col gap-3">
      <div className="flex items-center justify-between">
        <span className="label-caps">Strategy Analysis</span>
        <span className="font-mono text-[10px] text-white/30 tabular-nums">
          {lapsRemaining} LAPS LEFT
        </span>
      </div>

      <div className="grid grid-cols-2 gap-3">
        {cards.map((card) => {
          const color = VERDICT_COLOR[card.verdict];
          return (
            <motion.div
              key={card.title}
              layout
              className="rounded-lg p-3 border flex flex-col gap-2"
              style={{
                borderColor: `${color}30`,
                backgroundColor: `${color}0A`,
              }}
            >
              {/* Title + verdict badge */}
              <div className="flex items-center justify-between gap-1">
                <span className="font-mono font-black text-[9px] uppercase tracking-widest text-white/50">
                  {card.title}
                </span>
                <motion.span
                  key={card.verdictLabel}
                  initial={{ opacity: 0, scale: 0.75 }}
                  animate={{ opacity: 1, scale: 1 }}
                  className="font-mono font-black text-[9px] tracking-widest px-1.5 py-0.5 rounded"
                  style={{
                    color,
                    backgroundColor: `${color}1A`,
                    border: `1px solid ${color}33`,
                  }}
                >
                  {card.verdictLabel}
                </motion.span>
              </div>

              {/* Subtitle */}
              <p className="font-mono text-[8px] text-white/25 leading-tight">
                {card.subtitle}
              </p>

              {/* Detail */}
              <motion.p
                key={card.detail}
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                className="font-mono text-[9px] leading-snug"
                style={{ color }}
              >
                {card.detail}
              </motion.p>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}
