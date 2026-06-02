"""
Manages live race sessions tied to WebSocket connections.
Each session owns one RaceState and knows how to advance it and
serialise the result into the lap-broadcast payload.
"""
from __future__ import annotations

import asyncio
import fastf1
import logging
import os
import pandas as pd
from typing import Any

log = logging.getLogger(__name__)

from models.race_state import RaceState, DriverState
from models.tire_model import TireCompound, COMPOUND_CLIFF_LAP
from models.pit_stop_model import PitDecision
from services.simulation_engine import build_initial_state, simulate_lap

# ── constants ──────────────────────────────────────────────────────────────

CACHE_DIR = os.path.join(os.path.dirname(__file__), "..", "cache")

TEAM_COLORS: dict[str, str] = {
    "Red Bull Racing": "#3671C6",
    "Ferrari": "#E8002D",
    "Mercedes": "#27F4D2",
    "McLaren": "#FF8000",
    "Aston Martin": "#358C75",
    "Alpine": "#0093CC",
    "Williams": "#64C4FF",
    "RB": "#6692FF",
    "Kick Sauber": "#52E252",
    "Haas F1 Team": "#B6BABD",
    "AlphaTauri": "#5E8FAA",
    "Alfa Romeo": "#C92D4B",
    "Racing Point": "#F596C8",
    "Renault": "#FFF500",
    "Toro Rosso": "#469BFF",
    "Force India": "#F596C8",
    "Sauber": "#9B0000",
}


# ── tire health ────────────────────────────────────────────────────────────

def compute_tire_health(compound: TireCompound, age: int) -> float:
    """Return 0‑1 remaining performance.  Drops faster after cliff lap."""
    cliff = COMPOUND_CLIFF_LAP[compound]
    if age <= 0:
        return 1.0
    if age <= cliff:
        return round(1.0 - 0.65 * (age / cliff), 3)
    post = age - cliff
    remaining = max(cliff // 2, 1)
    return round(max(0.0, 0.35 * (1.0 - post / remaining)), 3)


# ── FastF1 grid loader ─────────────────────────────────────────────────────

def _load_race_grid(season: int, round_number: int) -> dict[str, Any]:
    """
    Blocking call (run in a thread).  Returns grid + driver metadata.

    Grid order  → FastF1 qualifying results (exact historical starting order).
    Base pace   → qualifying lap-time deltas anchored to actual race pace.
                  This ensures SAI (pole) runs faster than TSU (P11 in quali)
                  even though TSU's raw race laps may look faster (fresh-tyre
                  outlap pollution).
    """
    fastf1.Cache.enable_cache(CACHE_DIR)
    session = fastf1.get_session(season, round_number, "R")
    session.load(laps=True, telemetry=False, weather=True, messages=False)

    laps: pd.DataFrame = session.laps
    total_laps = int(laps["LapNumber"].max()) if not laps.empty else 57
    circuit_name = session.event["Location"]

    # ── Step 1: load qualifying session ───────────────────────────────────
    # qual_grid : abbr → starting position (1 = pole)
    # qual_best : abbr → personal best lap time in seconds
    qual_grid: dict[str, int]   = {}
    qual_best: dict[str, float] = {}

    try:
        q_session = fastf1.get_session(season, round_number, "Q")
        q_session.load(laps=True, telemetry=False, weather=False, messages=False)
        q_results: pd.DataFrame = q_session.results
        q_laps:    pd.DataFrame = q_session.laps

        # Grid positions ─────────────────────────────────────────────────
        if "Position" in q_results.columns and q_results["Position"].notna().any():
            for _, row in q_results.iterrows():
                abbr = str(row.get("Abbreviation", "")).strip()
                pos  = row.get("Position")
                if abbr and pos is not None and pd.notna(pos):
                    try:
                        qual_grid[abbr] = int(float(pos))
                    except (ValueError, TypeError):
                        pass

        # Best lap time per driver (pure flying-lap pace) ────────────────
        for drv_num in q_session.drivers:
            q_info = q_session.get_driver(drv_num)
            q_abbr = str(q_info.get("Abbreviation", str(drv_num))).strip()
            q_drv_laps = q_laps.pick_drivers([drv_num])
            valid_q = [
                t.total_seconds()
                for t in q_drv_laps["LapTime"].dropna()
                if 60 < t.total_seconds() < 140   # covers wet/slow circuits (Monaco, Spa)
            ]
            if valid_q:
                qual_best[q_abbr] = min(valid_q)

        # Fallback: if Position column was empty, derive order from lap times
        if not qual_grid and qual_best:
            log.warning("Position column empty – deriving grid from Q lap times")
            for i, (abbr, _) in enumerate(
                sorted(qual_best.items(), key=lambda kv: kv[1]), start=1
            ):
                qual_grid[abbr] = i

        log.info("Qualifying grid: %s",
                 " ".join(f"P{p} {a}" for a, p in
                          sorted(qual_grid.items(), key=lambda kv: kv[1])[:6]))
        log.info("Qualifying best times (top 5): %s",
                 [(a, round(t, 3)) for a, t in
                  sorted(qual_best.items(), key=lambda kv: kv[1])[:5]])
    except Exception as exc:
        log.warning("Could not load qualifying data – falling back to pace order: %s", exc)

    # ── Step 2: collect raw race pace per driver ───────────────────────────
    grid: list[dict] = []
    driver_info: dict[str, dict] = {}

    for drv_num in session.drivers:
        info    = session.get_driver(drv_num)
        drv_laps = laps.pick_drivers([drv_num])
        if drv_laps.empty:
            continue

        raw_times = sorted([
            t.total_seconds()
            for t in drv_laps["LapTime"].dropna()
            if 60 < t.total_seconds() < 130
        ])
        n = max(1, len(raw_times) // 3)
        raw_race_pace = round(sum(raw_times[:n]) / n, 3) if raw_times else 103.0

        first_compound = "MEDIUM"
        for _, lap in drv_laps.sort_values("LapNumber").iterrows():
            c = str(lap.get("Compound", ""))
            if c in ("SOFT", "MEDIUM", "HARD"):
                first_compound = c
                break

        abbr = info.get("Abbreviation", str(drv_num))
        team = info.get("TeamName", "Unknown")

        grid.append({
            "driver":        abbr,
            "base_lap_time": raw_race_pace,   # placeholder; recalibrated below
            "_raw_pace":     raw_race_pace,   # kept for reference pace anchor
            "compound":      first_compound,
            "grid_position": qual_grid.get(abbr, 99),
        })
        driver_info[abbr] = {
            "abbreviation": abbr,
            "full_name":    info.get("FullName", abbr),
            "team":         team,
            "team_color":   TEAM_COLORS.get(team, "#888888"),
            "driver_number": str(drv_num),
        }

    # ── Step 3: recalibrate base_pace from qualifying deltas ───────────────
    # Problem with raw race laps: a driver who pitted twice and did fast
    # outlaps on fresh softs looks artificially quick.
    # Fix: use qualifying lap-time gaps (clean single-lap pace) to set the
    # RELATIVE performance spread, anchored to the mean race pace of the
    # top-5 qualifying drivers (who are the true front-runners).
    if qual_best and grid:
        pole_q = min(qual_best.values())

        # Reference race pace = mean raw race pace of the top-5 quali drivers
        top5_abbrs = {a for a, _ in
                      sorted(qual_best.items(), key=lambda kv: kv[1])[:5]}
        ref_paces  = [e["_raw_pace"] for e in grid if e["driver"] in top5_abbrs]
        ref_race   = sum(ref_paces) / len(ref_paces) if ref_paces else 103.0
        log.info("Reference race pace (top-5 quali avg): %.3f s", ref_race)

        for entry in grid:
            abbr = entry["driver"]
            if abbr in qual_best:
                # Qualifying delta → race pace delta (1-to-1 mapping)
                q_delta = qual_best[abbr] - pole_q
                entry["base_lap_time"] = round(ref_race + q_delta, 3)
            else:
                # Driver missing from qualifying (DNS, etc.) → midfield default
                entry["base_lap_time"] = round(ref_race + 2.0, 3)

    # Cap spread at 2.5 s so extreme outliers don't lap the field repeatedly
    if grid:
        fastest = min(e["base_lap_time"] for e in grid)
        for entry in grid:
            entry["base_lap_time"] = min(entry["base_lap_time"], fastest + 2.5)

    # Sort by qualifying position and remove temp key
    grid.sort(key=lambda x: x.get("grid_position", 99))
    for entry in grid:
        entry.pop("_raw_pace", None)

    log.info("Final starting grid + pace (top 6): %s",
             " ".join(f"P{x['grid_position']} {x['driver']} {x['base_lap_time']:.2f}s"
                      for x in grid[:6]))

    # ── Step 4: build per-lap weather map from FastF1 telemetry ──────────
    weather_map = _load_weather_map(session, total_laps)

    return {
        "circuit_name": circuit_name,
        "total_laps":   total_laps,
        "grid":         grid,
        "driver_info":  driver_info,
        "weather_map":  weather_map,
    }


# ── weather helpers ────────────────────────────────────────────────────────

def _load_weather_map(fastf1_session: Any, total_laps: int) -> dict[int, dict]:
    """
    Build a lap-indexed weather lookup from FastF1 weather telemetry.

    Returns:
        {lap_number: {"condition": "DRY"|"DAMP"|"WET",
                      "rainfall":  bool,
                      "track_temp": float}}

    Falls back to an all-DRY map if weather data is unavailable.
    """
    try:
        weather_df: pd.DataFrame = fastf1_session.weather_data
        laps_df: pd.DataFrame    = fastf1_session.laps

        if weather_df is None or weather_df.empty:
            log.warning("No FastF1 weather data — using all-DRY fallback")
            return _dry_fallback(total_laps)

        # One representative start-time per lap
        lap_starts = (
            laps_df[["LapNumber", "LapStartTime"]]
            .dropna()
            .drop_duplicates("LapNumber")
            .sort_values("LapStartTime")
            .reset_index(drop=True)
        )

        # Keep only the columns we need and ensure sorted
        weather_cols = [c for c in ("Time", "Rainfall", "TrackTemp") if c in weather_df.columns]
        weather_sorted = (
            weather_df[weather_cols]
            .dropna(subset=["Time"])
            .sort_values("Time")
            .reset_index(drop=True)
        )

        merged = pd.merge_asof(
            lap_starts,
            weather_sorted,
            left_on="LapStartTime",
            right_on="Time",
            direction="nearest",
        )

        raw: dict[int, dict] = {}
        for _, row in merged.iterrows():
            lap      = int(row["LapNumber"])
            rainfall = bool(row.get("Rainfall", False))
            track_t  = float(row.get("TrackTemp", 35.0))
            raw[lap] = {"rainfall": rainfall, "track_temp": round(track_t, 1)}

        _compute_conditions(raw)

        rain_laps = sum(1 for v in raw.values() if v["rainfall"])
        log.info(
            "Weather map loaded: %d laps total, %d rain laps (%s)",
            len(raw), rain_laps,
            "WET race" if rain_laps > 10 else "dry race" if rain_laps == 0 else "mixed",
        )
        return raw

    except Exception as exc:
        log.warning("Weather map error (%s) — using all-DRY fallback", exc)
        return _dry_fallback(total_laps)


def _compute_conditions(weather_map: dict[int, dict]) -> None:
    """
    Mutate weather_map in-place: add a 'condition' key per lap.

    condition logic:
      rainfall == False           → "DRY"
      rainfall == True, laps 1-3  → "DAMP"  (track still has dry patches)
      rainfall == True, lap 4+    → "WET"   (fully wet)
    """
    rain_streak = 0
    for lap in sorted(weather_map.keys()):
        data = weather_map[lap]
        if data["rainfall"]:
            rain_streak += 1
            data["condition"] = "DAMP" if rain_streak <= 3 else "WET"
        else:
            rain_streak = 0
            data["condition"] = "DRY"


def _dry_fallback(total_laps: int) -> dict[int, dict]:
    return {
        lap: {"rainfall": False, "track_temp": 35.0, "condition": "DRY"}
        for lap in range(1, total_laps + 1)
    }


# ── RaceSession ────────────────────────────────────────────────────────────

class RaceSession:
    def __init__(
        self,
        session_id: str,
        state: RaceState,
        player_driver: str,
        driver_info: dict[str, dict],
        rival_drivers: dict[str, str] | None = None,  # team_name → driver_code
        difficulty: str = "medium",
    ) -> None:
        self.session_id = session_id
        self.state = state
        self.player_driver = player_driver
        self.driver_info = driver_info
        # Part 1: stored for Part 3 (AI Strategist) to use
        self.rival_drivers: dict[str, str] = rival_drivers or {}
        self.difficulty = difficulty
        # Part 2: real weather data keyed by lap number
        self.weather_map: dict[int, dict] = {}
        self.paused = False
        self._pending_pit: PitDecision | None = None

    def queue_player_pit(self, compound: TireCompound) -> None:
        """Queue a player-requested pit stop for the next lap."""
        player = self.state.driver(self.player_driver)
        if player and player.tire.compound == compound:
            log.warning(
                "Session %s: player tried to fit same compound (%s) — ignored",
                self.session_id, compound.value,
            )
            return   # silently reject; frontend should have blocked this
        self._pending_pit = PitDecision(
            driver=self.player_driver,
            lap=self.state.current_lap + 1,
            new_compound=compound,
        )
        log.info("Session %s: player pit queued — %s on lap %d",
                 self.session_id, compound.value, self.state.current_lap + 1)

    # Called from async context — keep sync so it stays off the event loop
    def advance_lap(self) -> None:
        pit_decisions: list[PitDecision] = []
        if self._pending_pit is not None:
            pit_decisions.append(self._pending_pit)
            self._pending_pit = None

        # Look up real weather for the upcoming lap
        next_lap = self.state.current_lap + 1
        lap_weather = self.weather_map.get(next_lap)
        weather_override: str | None = lap_weather["condition"] if lap_weather else None

        self.state, _ = simulate_lap(
            self.state,
            pit_decisions=pit_decisions,
            weather_override=weather_override,
        )

    def driver_metadata(self) -> list[dict]:
        """One-shot payload sent in the 'ready' message."""
        return list(self.driver_info.values())

    def to_broadcast(self) -> dict[str, Any]:
        sorted_drivers = self.state.sorted_drivers()
        leader = sorted_drivers[0] if sorted_drivers else None
        leader_time = leader.race_time if leader else 0.0

        # Build fast gap lookup from the gaps list
        gap_ahead: dict[str, float | None] = {}
        gap_behind: dict[str, float | None] = {}
        for g in self.state.gaps:
            gap_ahead[g.behind_driver] = round(g.gap_seconds, 3)
            gap_behind[g.ahead_driver] = round(g.gap_seconds, 3)

        drivers_payload: list[dict] = []
        for drv in sorted_drivers:
            info = self.driver_info.get(drv.driver_code, {})
            health = compute_tire_health(drv.tire.compound, drv.tire.age)
            drivers_payload.append(
                {
                    "code": drv.driver_code,
                    "name": info.get("full_name", drv.driver_code),
                    "team": info.get("team", ""),
                    "team_color": info.get("team_color", "#888"),
                    "position": drv.position,
                    "gap_to_leader": round(drv.race_time - leader_time, 3)
                    if leader and drv.driver_code != leader.driver_code
                    else 0.0,
                    "gap_ahead": gap_ahead.get(drv.driver_code),
                    "gap_behind": gap_behind.get(drv.driver_code),
                    "tire_compound": drv.tire.compound.value,
                    "tire_age": drv.tire.age,
                    "tire_health": health,
                    "last_lap_time": drv.last_lap_time,
                    "pit_stops": drv.pit_count,
                    "is_pitting": False,
                    "is_player": drv.driver_code == self.player_driver,
                }
            )

        # Pull track temperature for the current lap from the real weather map
        current_lap_weather = self.weather_map.get(self.state.current_lap, {})
        track_temp = current_lap_weather.get("track_temp", 35.0)

        return {
            "type": "lap_update",
            "lap": self.state.current_lap,
            "total_laps": self.state.total_laps,
            "session_id": self.session_id,
            "drivers": drivers_payload,
            "safety_car": self.state.safety_car_active,
            "sc_laps_remaining": self.state.sc_laps_remaining,
            "safety_car_probability": 0.03,
            "weather": self.state.weather,           # "DRY" | "DAMP" | "WET" — unchanged
            "rain_laps_remaining": self.state.rain_laps_remaining,
            "track_temp": track_temp,                # additive field (Part 2)
            "player_driver_code": self.player_driver,
        }


# ── factory ────────────────────────────────────────────────────────────────

def _identify_rival_drivers(
    rival_teams: list[str],
    grid: list[dict],
    driver_info: dict[str, dict],
) -> dict[str, str]:
    """
    Return {team_name: driver_code} for the lead driver of each rival team.
    The grid is already sorted by qualifying position, so the first driver
    found for each team is the highest qualifier (the "lead" driver).
    """
    result: dict[str, str] = {}
    for entry in grid:
        code = entry["driver"]
        team = driver_info.get(code, {}).get("team", "")
        if team in rival_teams and team not in result:
            result[team] = code
        if len(result) == len(rival_teams):
            break  # found one driver per rival team — done
    if len(result) < len(rival_teams):
        missing = set(rival_teams) - set(result.keys())
        log.warning("Could not find drivers for rival teams: %s", missing)
    return result


async def create_race_session(
    session_id: str,
    season: int,
    round_number: int,
    player_driver: str,
    rival_teams: list[str] | None = None,
    difficulty: str = "medium",
) -> RaceSession:
    grid_data = await asyncio.to_thread(_load_race_grid, season, round_number)

    state = build_initial_state(
        season=season,
        round_number=round_number,
        circuit_name=grid_data["circuit_name"],
        total_laps=grid_data["total_laps"],
        starting_grid=grid_data["grid"],
    )

    rival_drivers = _identify_rival_drivers(
        rival_teams or [],
        grid_data["grid"],
        grid_data["driver_info"],
    )
    log.info(
        "Session %s rivals: %s",
        session_id,
        ", ".join(f"{t}→{d}" for t, d in rival_drivers.items()),
    )

    session = RaceSession(
        session_id=session_id,
        state=state,
        player_driver=player_driver,
        driver_info=grid_data["driver_info"],
        rival_drivers=rival_drivers,
        difficulty=difficulty,
    )
    session.weather_map = grid_data.get("weather_map", {})
    return session
