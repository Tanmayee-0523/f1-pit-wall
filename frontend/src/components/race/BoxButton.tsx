"use client";

import { motion } from "framer-motion";

interface Props {
  pitStops: number;
  disabled: boolean;
  pitPending: boolean;
  safetyCar: boolean;
  onClick: () => void;
}

export default function BoxButton({
  pitStops,
  disabled,
  pitPending,
  safetyCar,
  onClick,
}: Props) {
  const isDisabled = disabled || pitPending;

  let label: string;
  if (pitPending) label = "BOXING NEXT LAP…";
  else if (safetyCar) label = "BOX FOR FREE STOP";
  else label = "BOX THIS LAP";

  // Colour palette
  const accentColor = safetyCar ? "#22c55e" : "#E8002D";
  const accentGlow  = safetyCar ? "rgba(34,197,94,0.45)" : "rgba(232,0,45,0.45)";

  return (
    <div className="flex flex-col gap-2">
      <div className="flex items-center justify-between">
        <span className="label-caps">Pit Strategy</span>
        {!pitPending && (
          <span className="font-mono text-[10px] text-white/30 tabular-nums">
            STOP {pitStops + 1} NEXT
          </span>
        )}
      </div>

      <motion.button
        onClick={!isDisabled ? onClick : undefined}
        disabled={isDisabled}
        className={[
          "relative w-full py-3 rounded-lg font-mono font-black text-xs",
          "tracking-widest uppercase border transition-colors duration-150 overflow-hidden",
          isDisabled ? "cursor-not-allowed" : "cursor-pointer",
        ].join(" ")}
        style={{
          borderColor: isDisabled ? "rgba(255,255,255,0.08)" : accentColor,
          color: isDisabled ? "rgba(255,255,255,0.22)" : "white",
          backgroundColor: "rgba(0,0,0,0)",
        }}
        // Hover: fill with accent
        whileHover={
          !isDisabled
            ? { backgroundColor: accentColor, boxShadow: `0 0 18px ${accentGlow}` }
            : {}
        }
        whileTap={!isDisabled ? { scale: 0.97 } : {}}
        // Pulse when SC window open; fade-blink when pending
        animate={
          pitPending
            ? { opacity: [1, 0.45, 1] }
            : safetyCar && !isDisabled
            ? {
                boxShadow: [
                  `0 0 0px ${accentGlow}`,
                  `0 0 20px ${accentGlow}`,
                  `0 0 0px ${accentGlow}`,
                ],
              }
            : {}
        }
        transition={{ repeat: Infinity, duration: pitPending ? 0.9 : 1.6 }}
      >
        {label}
      </motion.button>
    </div>
  );
}
