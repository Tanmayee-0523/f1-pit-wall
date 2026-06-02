"use client";

import { motion } from "framer-motion";
import { Check } from "lucide-react";
import type { Driver } from "@/types/f1";
import { cn } from "@/lib/utils";

// ── Team metadata ─────────────────────────────────────────────────────────────

export interface TeamMeta {
  name: string;
  color: string;
  personality: string;
}

export const ALL_TEAMS: TeamMeta[] = [
  { name: "Red Bull Racing", color: "#3671C6", personality: "Aggressive, undercut-focused" },
  { name: "Ferrari",         color: "#E8002D", personality: "Unpredictable, occasional errors" },
  { name: "Mercedes",        color: "#27F4D2", personality: "Conservative, overcut-preferred" },
  { name: "McLaren",         color: "#FF8000", personality: "Opportunistic, reacts to safety car" },
  { name: "Aston Martin",    color: "#358C75", personality: "Defensive, protects position" },
  { name: "Alpine",          color: "#0093CC", personality: "Gambler, tries unusual strategies" },
  { name: "Williams",        color: "#64C4FF", personality: "Survival mode, extends stints" },
  { name: "Haas F1 Team",   color: "#B6BABD", personality: "Aggressive on safety car windows" },
  { name: "RB",              color: "#6692FF", personality: "Mirrors Red Bull strategy" },
  { name: "Kick Sauber",    color: "#52E252", personality: "Unpredictable, limited data" },
];

// ── helpers ───────────────────────────────────────────────────────────────────

/** First driver abbreviation found for a given team in the loaded driver list */
function getLeadDriver(teamName: string, drivers: Driver[]): string | null {
  return drivers.find((d) => d.team === teamName)?.abbreviation ?? null;
}

// ── props ─────────────────────────────────────────────────────────────────────

interface Props {
  /** Currently loaded drivers for the selected race (may be empty while loading) */
  drivers: Driver[];
  /** Team name of the player's chosen driver — this card is disabled */
  playerTeam: string | null;
  /** Currently selected rival team names (max 3) */
  selected: string[];
  /** Called with a new selected array whenever the user clicks a card */
  onSelect: (teams: string[]) => void;
}

// ── component ─────────────────────────────────────────────────────────────────

export default function RivalSelector({
  drivers,
  playerTeam,
  selected,
  onSelect,
}: Props) {
  function handleToggle(teamName: string) {
    if (teamName === playerTeam) return; // player's own team — ignore

    if (selected.includes(teamName)) {
      // Deselect
      onSelect(selected.filter((t) => t !== teamName));
    } else if (selected.length < 3) {
      // Room available — add
      onSelect([...selected, teamName]);
    } else {
      // Already 3 — drop the oldest (index 0) and add the new one
      onSelect([...selected.slice(1), teamName]);
    }
  }

  const selectionCount = selected.length;

  return (
    <div className="flex flex-col gap-3">
      {/* Section header */}
      <div className="flex items-center justify-between">
        <div>
          <p className="label-caps mb-0.5">AI Rivals</p>
          <p className="font-mono text-[10px] text-white/30">
            Select 3 teams to compete against
          </p>
        </div>
        {/* Selection counter badge */}
        <span
          className={cn(
            "font-mono text-[10px] font-bold tabular-nums px-2.5 py-1 rounded-full border transition-colors",
            selectionCount === 3
              ? "border-f1-red/50 text-f1-red bg-f1-red/10"
              : "border-white/10 text-white/30 bg-transparent"
          )}
        >
          {selectionCount} / 3
        </span>
      </div>

      {/* Team grid — 2 columns */}
      <div className="grid grid-cols-2 gap-2">
        {ALL_TEAMS.map((team) => {
          const isPlayerTeam = team.name === playerTeam;
          const isSelected   = selected.includes(team.name);
          const leadDriver   = getLeadDriver(team.name, drivers);
          const selIdx       = selected.indexOf(team.name); // 0 = oldest pick

          return (
            <motion.button
              key={team.name}
              onClick={() => handleToggle(team.name)}
              disabled={isPlayerTeam}
              whileHover={!isPlayerTeam ? { scale: 1.02 } : {}}
              whileTap={!isPlayerTeam ? { scale: 0.97 } : {}}
              className={cn(
                "relative flex items-stretch gap-0 rounded-lg border overflow-hidden",
                "text-left transition-all duration-150",
                isPlayerTeam
                  ? "cursor-not-allowed opacity-35"
                  : isSelected
                  ? "cursor-pointer border-f1-red"
                  : "cursor-pointer border-white/[0.08] hover:border-white/20"
              )}
              style={
                isSelected
                  ? { backgroundColor: "rgba(232,0,45,0.08)" }
                  : { backgroundColor: "rgba(255,255,255,0.025)" }
              }
            >
              {/* Left colour bar */}
              <div
                className="w-[3px] shrink-0"
                style={{
                  backgroundColor: isPlayerTeam
                    ? "rgba(255,255,255,0.1)"
                    : isSelected
                    ? team.color
                    : `${team.color}55`,
                }}
              />

              {/* Content */}
              <div className="flex-1 px-2.5 py-2.5 min-w-0">
                <p
                  className={cn(
                    "font-mono font-bold text-[11px] uppercase tracking-wide leading-tight truncate",
                    isPlayerTeam
                      ? "text-white/25"
                      : isSelected
                      ? "text-white"
                      : "text-white/60"
                  )}
                >
                  {team.name}
                </p>
                <p
                  className={cn(
                    "font-mono text-[9px] mt-0.5 tabular-nums",
                    isPlayerTeam ? "text-white/15" : "text-white/30"
                  )}
                >
                  {leadDriver
                    ? leadDriver
                    : drivers.length > 0
                    ? "—"
                    : "…"}
                </p>
              </div>

              {/* Right-side indicators */}
              <div className="shrink-0 flex items-center pr-2">
                {isPlayerTeam ? (
                  <span className="font-mono text-[7px] text-white/20 uppercase tracking-widest">
                    YOU
                  </span>
                ) : isSelected ? (
                  <motion.div
                    initial={{ scale: 0 }}
                    animate={{ scale: 1 }}
                    className="w-4 h-4 rounded-full bg-f1-red flex items-center justify-center"
                  >
                    <Check size={9} strokeWidth={3} className="text-white" />
                  </motion.div>
                ) : null}
              </div>
            </motion.button>
          );
        })}
      </div>

      {/* Validation hint */}
      {selectionCount > 0 && selectionCount < 3 && (
        <p className="font-mono text-[10px] text-f1-red/70 text-center">
          Select {3 - selectionCount} more {3 - selectionCount === 1 ? "team" : "teams"} to continue
        </p>
      )}
    </div>
  );
}
