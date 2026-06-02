"use client";

import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ReferenceLine,
  ReferenceArea,
  ResponsiveContainer,
  Legend,
} from "recharts";
import type { TireStint, TireCompound } from "./types/race";

const COMPOUND_COLOR: Record<TireCompound, string> = {
  SOFT:         "#E8002D",
  MEDIUM:       "#FFD700",
  HARD:         "#DDDDDD",
  INTERMEDIATE: "#39B54A",
  WET:          "#0067FF",
};

interface TooltipPayload {
  value: number;
  dataKey: string;
  color: string;
}

function CustomTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: TooltipPayload[];
  label?: number;
}) {
  if (!active || !payload?.length) return null;
  return (
    <div className="glass rounded-lg px-3 py-2 text-xs font-mono">
      <p className="text-white/50 mb-1">Lap {label}</p>
      {payload.map((p) => (
        <p key={p.dataKey} style={{ color: p.color }}>
          {p.dataKey}: {Math.round(p.value * 100)}%
        </p>
      ))}
    </div>
  );
}

interface Props {
  stints: TireStint[];
  currentLap: number;
  totalLaps: number;
}

export default function TireDegradationChart({ stints, currentLap, totalLaps }: Props) {
  if (stints.length === 0) {
    return (
      <div className="glass rounded-xl p-5 flex items-center justify-center h-48">
        <span className="font-mono text-xs text-white/20">Tire data loading…</span>
      </div>
    );
  }

  return (
    <div className="glass rounded-xl p-5">
      <div className="flex items-center justify-between mb-4">
        <span className="label-caps">Tire Degradation</span>
        <div className="flex items-center gap-3">
          {stints.map((s, i) => (
            <div key={i} className="flex items-center gap-1.5">
              <span
                className="w-2 h-2 rounded-full"
                style={{ backgroundColor: COMPOUND_COLOR[s.compound] }}
              />
              <span className="font-mono text-[10px] text-white/40">
                S{i + 1} {s.compound}
              </span>
            </div>
          ))}
        </div>
      </div>

      <ResponsiveContainer width="100%" height={180}>
        <LineChart margin={{ top: 4, right: 8, bottom: 4, left: -20 }}>
          <CartesianGrid
            strokeDasharray="3 3"
            stroke="rgba(255,255,255,0.05)"
            vertical={false}
          />
          <XAxis
            dataKey="lap"
            type="number"
            domain={[1, totalLaps]}
            tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10, fontFamily: "var(--font-jetbrains-mono)" }}
            tickLine={false}
            axisLine={{ stroke: "rgba(255,255,255,0.08)" }}
          />
          <YAxis
            domain={[0, 1]}
            tickFormatter={(v: number) => `${Math.round(v * 100)}%`}
            tick={{ fill: "rgba(255,255,255,0.3)", fontSize: 10, fontFamily: "var(--font-jetbrains-mono)" }}
            tickLine={false}
            axisLine={false}
          />
          <Tooltip content={<CustomTooltip />} />

          {/* Cliff / critical zone */}
          <ReferenceArea
            y1={0}
            y2={0.25}
            fill="rgba(232,0,45,0.06)"
            label={{ value: "CLIFF", position: "insideTopRight", fill: "rgba(232,0,45,0.3)", fontSize: 9 }}
          />

          {/* Current lap line */}
          {currentLap > 0 && (
            <ReferenceLine
              x={currentLap}
              stroke="rgba(232,0,45,0.6)"
              strokeDasharray="4 3"
              label={{ value: "NOW", position: "top", fill: "#E8002D", fontSize: 9 }}
            />
          )}

          {stints.map((stint, i) => (
            <Line
              key={i}
              data={stint.data}
              dataKey="health"
              name={`S${i + 1} ${stint.compound}`}
              stroke={COMPOUND_COLOR[stint.compound]}
              strokeWidth={2}
              dot={false}
              activeDot={{ r: 3, fill: COMPOUND_COLOR[stint.compound] }}
              isAnimationActive={false}
            />
          ))}
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
