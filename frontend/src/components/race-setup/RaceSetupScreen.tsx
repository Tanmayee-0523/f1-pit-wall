"use client";

import { useState, useEffect } from "react";
import { useRouter } from "next/navigation";
import { motion, AnimatePresence } from "framer-motion";
import { Flag, Loader2, AlertCircle, Play } from "lucide-react";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Button } from "@/components/ui/button";
import { fetchRaces, fetchDrivers } from "@/lib/api";
import { getCircuitMeta } from "@/lib/circuit-data";
import { getCircuitSvgPath } from "@/lib/circuit-svgs";
import type { Race, Driver, Difficulty } from "@/types/f1";
import { cn } from "@/lib/utils";
import RivalSelector from "./RivalSelector";

// ── constants ──────────────────────────────────────────────────────────────

const SEASONS = [2024, 2023, 2022, 2021, 2020, 2019, 2018];

const DIFFICULTY_OPTIONS: { value: Difficulty; label: string; desc: string }[] =
  [
    { value: "easy", label: "EASY", desc: "Generous tire windows & no rivals" },
    { value: "medium", label: "MED", desc: "Balanced — AI rival on 1-stop" },
    { value: "hard", label: "HARD", desc: "Aggressive AI, tight undercut windows" },
  ];

// ── animation variants ─────────────────────────────────────────────────────

// Cubic bezier as const tuple so TS sees [n,n,n,n], not number[]
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

const fadeUp = {
  hidden: { opacity: 0, y: 18 },
  visible: (i: number) => ({
    opacity: 1,
    y: 0,
    transition: { delay: i * 0.07, duration: 0.45, ease: EASE_OUT },
  }),
};

const slideRight = {
  hidden: { opacity: 0, x: 40 },
  visible: {
    opacity: 1,
    x: 0,
    transition: { duration: 0.55, ease: EASE_OUT },
  },
  exit: { opacity: 0, x: -20, transition: { duration: 0.2 } },
};

// ── sub-components ─────────────────────────────────────────────────────────

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="label-caps mb-2">{children}</p>
  );
}

function ErrorBanner({ message }: { message: string }) {
  return (
    <div className="flex items-center gap-2 px-3 py-2 rounded-md border border-red-900/60 bg-red-950/30 text-red-400 text-xs">
      <AlertCircle size={13} className="shrink-0" />
      <span>{message}</span>
    </div>
  );
}

// Circuit visualization card
function CircuitCard({ race }: { race: Race | null }) {
  const meta    = race ? getCircuitMeta(race.location)    : null;
  const svgPath = race ? getCircuitSvgPath(race.location) : null;

  return (
    <AnimatePresence mode="wait">
      {race ? (
        <motion.div
          key={race.round}
          variants={slideRight}
          initial="hidden"
          animate="visible"
          exit="exit"
          className="relative h-full glass rounded-2xl overflow-hidden flex flex-col p-8"
        >
          {/* large translucent round number */}
          <span
            className="absolute top-4 right-6 font-mono font-black text-[9rem] leading-none select-none pointer-events-none"
            style={{ color: "rgba(232,0,45,0.06)" }}
          >
            {String(race.round).padStart(2, "0")}
          </span>

          {/* ── Header ────────────────────────────────────────── */}
          <div className="shrink-0">
            <div className="flex items-center gap-3 mb-3">
              <span className="label-caps">Round {race.round}</span>
              <span className="w-1 h-1 rounded-full bg-white/20" />
              <span className="label-caps">{race.date}</span>
              {race.format !== "conventional" && (
                <span className="ml-auto px-2 py-0.5 rounded border border-f1-red/40 text-f1-red font-mono text-[10px] uppercase tracking-wider">
                  {race.format}
                </span>
              )}
            </div>

            <h2
              className="font-mono font-black uppercase leading-none mb-1"
              style={{ fontSize: "clamp(1.8rem, 3.5vw, 3rem)", color: "#f2f2f2" }}
            >
              {race.location}
            </h2>
            <h3 className="font-mono text-f1-red font-semibold text-lg uppercase tracking-wider mb-4">
              Grand Prix
            </h3>

            <div className="flex items-center gap-3 mb-4">
              <div className="h-px flex-1 bg-white/10" />
              <span className="text-xl">{meta?.flag ?? "🏁"}</span>
              <div className="h-px flex-1 bg-white/10" />
            </div>
          </div>

          {/* ── Track layout SVG — fills all remaining space ── */}
          <div className="flex-1 min-h-0 relative mb-4">
            {svgPath ? (
              <svg
                viewBox="0 0 500 500"
                className="w-full h-full"
                preserveAspectRatio="xMidYMid meet"
              >
                {/* wide road surface */}
                <path
                  d={svgPath}
                  fill="none"
                  stroke="rgba(255,255,255,0.06)"
                  strokeWidth="28"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
                {/* centre line */}
                <path
                  d={svgPath}
                  fill="none"
                  stroke="rgba(232,0,45,0.80)"
                  strokeWidth="7"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                />
              </svg>
            ) : (
              <div className="w-full h-full flex items-center justify-center">
                <span className="font-mono text-sm text-white/20">{race.country}</span>
              </div>
            )}
          </div>

          {/* ── Stats grid ────────────────────────────────────── */}
          {meta && (
            <div className="shrink-0 grid grid-cols-2 gap-px rounded-xl overflow-hidden border border-white/[0.06]">
              {[
                { label: "LAPS",         value: meta.laps           || "—" },
                { label: "TRACK LENGTH", value: meta.trackLengthKm  ? `${meta.trackLengthKm} km` : "—" },
                { label: "CORNERS",      value: meta.corners        || "—" },
                { label: "FIRST GP",     value: meta.firstGP        || "—" },
              ].map(({ label, value }) => (
                <div key={label} className="bg-white/[0.03] px-4 py-3">
                  <p className="label-caps mb-1">{label}</p>
                  <p className="font-mono font-semibold text-base text-white/90">{value}</p>
                </div>
              ))}
            </div>
          )}

          {/* subtle bottom accent line */}
          <div className="absolute bottom-0 left-0 right-0 h-0.5 bg-gradient-to-r from-transparent via-f1-red to-transparent opacity-60" />
        </motion.div>
      ) : (
        <motion.div
          key="empty"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          className="h-full glass rounded-2xl flex flex-col items-center justify-center gap-4 text-white/20"
        >
          <Flag size={40} strokeWidth={1} />
          <p className="font-mono text-sm uppercase tracking-widest">
            Select a circuit
          </p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

// Driver option in the dropdown
function DriverOption({ driver }: { driver: Driver }) {
  return (
    <div className="flex items-center gap-3 py-0.5">
      <span
        className="w-1 h-5 rounded-full shrink-0"
        style={{ backgroundColor: driver.team_color }}
      />
      <div className="flex flex-col min-w-0">
        <span className="font-mono text-sm font-semibold text-white/90 truncate">
          {driver.full_name}
        </span>
        <span className="font-mono text-[10px] text-white/40 truncate">
          {driver.team}
        </span>
      </div>
      <span className="ml-auto font-mono text-xs text-white/30 shrink-0">
        {driver.abbreviation}
      </span>
    </div>
  );
}

// ── main screen ────────────────────────────────────────────────────────────

export default function RaceSetupScreen() {
  const router = useRouter();
  const [season, setSeason] = useState(2023);
  const [races, setRaces] = useState<Race[]>([]);
  const [selectedRace, setSelectedRace] = useState<Race | null>(null);
  const [drivers, setDrivers] = useState<Driver[]>([]);
  const [selectedDriver, setSelectedDriver] = useState<Driver | null>(null);
  const [difficulty, setDifficulty] = useState<Difficulty>("medium");
  const [rivalTeams, setRivalTeams] = useState<string[]>([
    "Red Bull Racing",
    "Mercedes",
    "Ferrari",
  ]);

  const [loadingRaces, setLoadingRaces] = useState(false);
  const [loadingDrivers, setLoadingDrivers] = useState(false);
  const [racesError, setRacesError] = useState<string | null>(null);
  const [driversError, setDriversError] = useState<string | null>(null);

  // Load races when season changes
  useEffect(() => {
    let cancelled = false;
    setLoadingRaces(true);
    setRacesError(null);
    setRaces([]);
    setSelectedRace(null);
    setDrivers([]);
    setSelectedDriver(null);

    fetchRaces(season)
      .then((data) => {
        if (!cancelled) {
          setRaces(data.races);
          // default to first race
          if (data.races.length > 0) setSelectedRace(data.races[0]);
        }
      })
      .catch((err) => {
        if (!cancelled)
          setRacesError("Could not load races — is the backend running?");
      })
      .finally(() => { if (!cancelled) setLoadingRaces(false); });

    return () => { cancelled = true; };
  }, [season]);

  // Load drivers when race changes
  useEffect(() => {
    if (!selectedRace) return;
    let cancelled = false;
    setLoadingDrivers(true);
    setDriversError(null);
    setDrivers([]);
    setSelectedDriver(null);

    fetchDrivers(season, selectedRace.round)
      .then((data) => {
        if (!cancelled) {
          setDrivers(data.drivers);
          if (data.drivers.length > 0) setSelectedDriver(data.drivers[0]);
        }
      })
      .catch(() => {
        if (!cancelled)
          setDriversError("Could not load drivers for this race.");
      })
      .finally(() => { if (!cancelled) setLoadingDrivers(false); });

    return () => { cancelled = true; };
  }, [season, selectedRace]);

  // If the player picks a driver whose team is in the rival list, remove it
  useEffect(() => {
    if (!selectedDriver) return;
    setRivalTeams((prev) => prev.filter((t) => t !== selectedDriver.team));
  }, [selectedDriver?.team]);

  const canStart =
    !!selectedRace &&
    !!selectedDriver &&
    rivalTeams.length === 3 &&
    !loadingRaces &&
    !loadingDrivers;

  function handleStart() {
    if (!canStart) return;
    // Persist config for the game screen (Session 2)
    sessionStorage.setItem(
      "f1pw_config",
      JSON.stringify({ season, race: selectedRace, driver: selectedDriver, difficulty, rivalTeams })
    );
    router.push("/game");
  }

  return (
    <div className="min-h-screen bg-[#0a0a0a] bg-dot-grid flex flex-col">

      {/* ── top bar ──────────────────────────────────────────────────── */}
      <header className="relative z-10">
        {/* red stripe */}
        <div className="h-1 bg-f1-red w-full" />
        <div className="flex items-center justify-between px-8 py-4">
          <div className="flex items-center gap-3">
            <div className="w-2 h-6 bg-f1-red rounded-sm" />
            <span className="font-mono font-black text-xl tracking-[0.12em] uppercase text-white">
              F1 Pit Wall
            </span>
          </div>
          <div className="flex items-center gap-2">
            <span className="label-caps">Strategy Simulator</span>
            <span className="w-1.5 h-1.5 rounded-full bg-f1-red animate-pulse" />
          </div>
        </div>
        <div className="h-px bg-white/[0.06] mx-8" />
      </header>

      {/* ── body ─────────────────────────────────────────────────────── */}
      <main className="flex-1 grid grid-cols-1 lg:grid-cols-[420px_1fr] gap-6 p-8 max-w-7xl mx-auto w-full">

        {/* LEFT: form panel */}
        <div className="flex flex-col gap-5">

          <motion.div
            custom={0}
            variants={fadeUp}
            initial="hidden"
            animate="visible"
          >
            <p className="font-mono text-xs text-white/30 uppercase tracking-[0.2em] mb-1">
              Configure your race
            </p>
            <h1 className="font-mono font-black text-2xl uppercase tracking-wide text-white">
              Race Setup
            </h1>
          </motion.div>

          {/* Season */}
          <motion.div custom={1} variants={fadeUp} initial="hidden" animate="visible">
            <div className="glass rounded-xl p-4">
              <SectionLabel>Season</SectionLabel>
              <Select
                value={String(season)}
                onValueChange={(v) => setSeason(Number(v))}
              >
                <SelectTrigger className="w-full bg-white/[0.04] border-white/10 font-mono text-white focus:ring-f1-red">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent className="bg-[#141414] border-white/10">
                  {SEASONS.map((s) => (
                    <SelectItem
                      key={s}
                      value={String(s)}
                      className="font-mono text-white/80 hover:text-white focus:bg-white/10 focus:text-white"
                    >
                      {s} Season
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </motion.div>

          {/* Circuit */}
          <motion.div custom={2} variants={fadeUp} initial="hidden" animate="visible">
            <div className="glass rounded-xl p-4">
              <SectionLabel>Circuit</SectionLabel>
              {racesError ? (
                <ErrorBanner message={racesError} />
              ) : (
                <Select
                  value={selectedRace ? String(selectedRace.round) : ""}
                  onValueChange={(v) => {
                    const r = races.find((x) => String(x.round) === v);
                    if (r) setSelectedRace(r);
                  }}
                  disabled={loadingRaces || races.length === 0}
                >
                  <SelectTrigger className="w-full bg-white/[0.04] border-white/10 font-mono text-white focus:ring-f1-red">
                    {loadingRaces ? (
                      <span className="flex items-center gap-2 text-white/40">
                        <Loader2 size={13} className="animate-spin" />
                        Loading races…
                      </span>
                    ) : (
                      <SelectValue placeholder="Select circuit…" />
                    )}
                  </SelectTrigger>
                  <SelectContent className="bg-[#141414] border-white/10 max-h-64">
                    {races.map((r) => (
                      <SelectItem
                        key={r.round}
                        value={String(r.round)}
                        className="font-mono text-white/80 hover:text-white focus:bg-white/10 focus:text-white"
                      >
                        <span className="text-white/40 mr-2 tabular-nums">
                          R{String(r.round).padStart(2, "0")}
                        </span>
                        {r.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </motion.div>

          {/* Driver */}
          <motion.div custom={3} variants={fadeUp} initial="hidden" animate="visible">
            <div className="glass rounded-xl p-4">
              <SectionLabel>Your Driver</SectionLabel>
              {driversError ? (
                <ErrorBanner message={driversError} />
              ) : (
                <Select
                  value={selectedDriver?.abbreviation ?? ""}
                  onValueChange={(v) => {
                    const d = drivers.find((x) => x.abbreviation === v);
                    if (d) setSelectedDriver(d);
                  }}
                  disabled={loadingDrivers || drivers.length === 0 || !selectedRace}
                >
                  <SelectTrigger className="w-full bg-white/[0.04] border-white/10 text-white focus:ring-f1-red min-h-[44px]">
                    {loadingDrivers ? (
                      <span className="flex items-center gap-2 text-white/40 font-mono text-sm">
                        <Loader2 size={13} className="animate-spin" />
                        Loading drivers…
                      </span>
                    ) : selectedDriver ? (
                      <DriverOption driver={selectedDriver} />
                    ) : (
                      <span className="font-mono text-white/30 text-sm">
                        Select driver…
                      </span>
                    )}
                  </SelectTrigger>
                  <SelectContent className="bg-[#141414] border-white/10 max-h-72">
                    {drivers.map((d) => (
                      <SelectItem
                        key={d.abbreviation}
                        value={d.abbreviation}
                        className="focus:bg-white/10 focus:text-white py-1.5"
                      >
                        <DriverOption driver={d} />
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          </motion.div>

          {/* AI Rivals */}
          <motion.div custom={4} variants={fadeUp} initial="hidden" animate="visible">
            <div className="glass rounded-xl p-4">
              <RivalSelector
                drivers={drivers}
                playerTeam={selectedDriver?.team ?? null}
                selected={rivalTeams}
                onSelect={setRivalTeams}
              />
            </div>
          </motion.div>

          {/* Difficulty */}
          <motion.div custom={5} variants={fadeUp} initial="hidden" animate="visible">
            <div className="glass rounded-xl p-4">
              <SectionLabel>AI Difficulty</SectionLabel>
              <div className="grid grid-cols-3 gap-2">
                {DIFFICULTY_OPTIONS.map((opt) => (
                  <button
                    key={opt.value}
                    onClick={() => setDifficulty(opt.value)}
                    className={cn(
                      "relative py-3 rounded-lg border font-mono text-xs font-semibold tracking-widest uppercase transition-all duration-200",
                      difficulty === opt.value
                        ? "border-f1-red bg-f1-red/15 text-white glow-red-sm"
                        : "border-white/10 bg-white/[0.03] text-white/40 hover:border-white/20 hover:text-white/70"
                    )}
                    title={opt.desc}
                  >
                    {opt.label}
                    {difficulty === opt.value && (
                      <span className="absolute bottom-0 left-1/2 -translate-x-1/2 w-6 h-0.5 bg-f1-red rounded-full" />
                    )}
                  </button>
                ))}
              </div>
              {difficulty && (
                <p className="mt-2 font-mono text-[10px] text-white/30 text-center">
                  {DIFFICULTY_OPTIONS.find((o) => o.value === difficulty)?.desc}
                </p>
              )}
            </div>
          </motion.div>

          {/* CTA */}
          <motion.div custom={6} variants={fadeUp} initial="hidden" animate="visible">
            <motion.button
              onClick={handleStart}
              disabled={!canStart}
              className={cn(
                "w-full h-14 rounded-xl font-mono font-black text-sm tracking-[0.2em] uppercase",
                "flex items-center justify-center gap-3 transition-all duration-200",
                canStart
                  ? "bg-f1-red text-white glow-red cursor-pointer hover:brightness-110 active:scale-[0.98]"
                  : "bg-white/[0.06] text-white/25 cursor-not-allowed border border-white/10"
              )}
              whileHover={canStart ? { scale: 1.02 } : {}}
              whileTap={canStart ? { scale: 0.97 } : {}}
            >
              <Play size={16} fill="currentColor" />
              Start Simulation
            </motion.button>
          </motion.div>
        </div>

        {/* RIGHT: circuit card */}
        <motion.div
          initial={{ opacity: 0, x: 40 }}
          animate={{ opacity: 1, x: 0 }}
          transition={{ duration: 0.6, ease: [0.22, 1, 0.36, 1] }}
          className="hidden lg:block h-full min-h-[600px]"
        >
          <CircuitCard race={selectedRace} />
        </motion.div>
      </main>
    </div>
  );
}
