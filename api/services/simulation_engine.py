"""
Lap-by-lap race simulation engine.

Timing:
  LAP_INTERVAL_MS controls how many real milliseconds elapse between
  simulated laps in the WebSocket loop.  Lower = faster replay.

simulate_lap() takes the current RaceState, optionally a PitDecision for
any driver, and returns an updated RaceState plus a lap summary dict.
"""
from __future__ import annotations

LAP_INTERVAL_MS: int = 8000  # 8 s per simulated lap  ← tune this to taste

import random
from typing import Any

from models.race_state import RaceState, DriverState, SimulationSummary
from models.tire_model import TireState, TireCompound, COMPOUND_BASE_DELTA, COMPOUND_CLIFF_LAP
from models.gap_model import GapState
from models.pit_stop_model import PitDecision, execute_pit_stop

# ── constants ─────────────────────────────────────────────────────────────────

# Probability of a random safety car per lap
SC_PROB_PER_LAP = 0.03
SC_PROB_PER_LAP_FIRST_5 = 0.08  # higher in opening laps
SC_DURATION_LAPS = 4

# Safety car delta vs normal racing pace (seconds added per lap behind SC)
SC_LAP_TIME_DELTA = 15.0

# Small random variation added to each lap time (± seconds)
LAP_TIME_NOISE = 0.3

# Overtake resolution: probability that a faster car completes a pass per lap
OVERTAKE_BASE_PROB = 0.18

# ── weather constants ─────────────────────────────────────────────────────────

# Rain does not start in the first N laps (formation lap chaos excluded)
RAIN_EARLIEST_LAP = 6
# Probability of rain starting per lap (when currently DRY/DAMP)
RAIN_PROB_PER_LAP = 0.04
# How many laps the rain lasts before it stops
RAIN_DURATION_MIN = 5
RAIN_DURATION_MAX = 9
# How many laps the track stays DAMP after rain stops before going DRY
DAMP_DURATION_LAPS = 4

# Slick-tire lap-time penalty in wet/damp conditions (seconds added)
# This is large on purpose — in real F1 drivers immediately pit for rain tires
WET_SLICK_PENALTY  = 18.0   # SOFT/MEDIUM/HARD in heavy rain
DAMP_SLICK_PENALTY =  5.0   # SOFT/MEDIUM/HARD on drying track

# Wet-weather compounds get a total override of their tire_delta when it rains.
# COMPOUND_BASE_DELTA is calibrated for DRY — these values replace it in wet.
# Negative = faster than a MEDIUM in DRY (which is the reference at delta 0.0)
_WET_COMPOUND_OVERRIDE: dict[str, dict[TireCompound, float]] = {
    "WET": {
        TireCompound.INTERMEDIATE: -1.0,   # Good in heavy rain
        TireCompound.WET:          -4.0,   # Optimal in heavy rain
    },
    "DAMP": {
        TireCompound.INTERMEDIATE: -2.0,   # Best compound on drying track
        TireCompound.WET:           0.5,   # Full wet slightly too soft for damp
    },
}

_SLICK_COMPOUNDS = frozenset({TireCompound.SOFT, TireCompound.MEDIUM, TireCompound.HARD})
_WET_COMPOUNDS   = frozenset({TireCompound.INTERMEDIATE, TireCompound.WET})


# ── pit strategy helpers ──────────────────────────────────────────────────────

def _next_compound(current: TireCompound, laps_remaining: int) -> TireCompound:
    """
    Choose the next dry-weather compound after a pit stop.
    Rule: never return the same compound the driver is currently on.
    """
    if laps_remaining <= 20:
        # Sprint finish — prefer softs, but not if already on softs
        return TireCompound.SOFT if current != TireCompound.SOFT else TireCompound.MEDIUM

    if current == TireCompound.SOFT:
        return TireCompound.MEDIUM
    if current == TireCompound.MEDIUM:
        return TireCompound.HARD if laps_remaining > 30 else TireCompound.SOFT
    # HARD, INTERMEDIATE, WET → MEDIUM; if already MEDIUM somehow fall back to SOFT
    return TireCompound.MEDIUM if current != TireCompound.MEDIUM else TireCompound.SOFT


def _pit_stagger(driver_code: str) -> int:
    """Deterministic ±3 lap offset so all AI drivers don't pit on the same lap."""
    return (sum(ord(c) for c in driver_code) % 7) - 3  # −3 … +3


def _weather_delta(compound: TireCompound, weather: str, dry_tire_delta: float) -> float:
    """
    Adjust a tire's lap-time delta for the current weather.

    DRY  → returns dry_tire_delta unchanged.
    DAMP → adds a slick penalty, or overrides wet-compound delta.
    WET  → large slick penalty, or overrides wet-compound delta.

    Note: COMPOUND_BASE_DELTA bakes in +3 s for INTER and +6 s for WET,
    calibrated for dry.  Those values are WRONG in rain, so we override
    the whole delta for those compounds rather than adding to it.
    """
    if weather == "DRY":
        return dry_tire_delta

    override_map = _WET_COMPOUND_OVERRIDE.get(weather, {})
    if compound in override_map:
        # Replace dry delta entirely with the wet-calibrated value
        return override_map[compound]

    # Slick in wet/damp: original tire degradation still applies, plus weather penalty
    if compound in _SLICK_COMPOUNDS:
        penalty = WET_SLICK_PENALTY if weather == "WET" else DAMP_SLICK_PENALTY
        return dry_tire_delta + penalty

    return dry_tire_delta


# ── initialisation helpers ────────────────────────────────────────────────────

def build_initial_state(
    season: int,
    round_number: int,
    circuit_name: str,
    total_laps: int,
    starting_grid: list[dict],  # [{"driver": "VER", "base_lap_time": 92.3, "compound": "MEDIUM"}, ...]
) -> RaceState:
    """
    Build a fresh RaceState from a starting grid definition.
    starting_grid is ordered by grid position (index 0 = P1).
    """
    drivers = []
    for pos, entry in enumerate(starting_grid, start=1):
        compound = TireCompound(entry.get("compound", "MEDIUM"))
        base = float(entry["base_lap_time"])
        drivers.append(
            DriverState(
                driver_code=entry["driver"],
                position=pos,
                race_time=0.0,
                last_lap_time=base,
                base_pace=base,
                tire=TireState(compound=compound, age=0),
            )
        )

    # Build gap chain: each car starts 0.5s behind the one ahead
    gaps = []
    for i in range(len(drivers) - 1):
        gaps.append(
            GapState(
                ahead_driver=drivers[i].driver_code,
                behind_driver=drivers[i + 1].driver_code,
                gap_seconds=0.5 + random.uniform(0.0, 2.0),
            )
        )

    return RaceState(
        season=season,
        round_number=round_number,
        circuit_name=circuit_name,
        total_laps=total_laps,
        current_lap=0,
        drivers=drivers,
        gaps=gaps,
    )


# ── core simulation step ──────────────────────────────────────────────────────

def simulate_lap(
    state: RaceState,
    pit_decisions: list[PitDecision] | None = None,
    weather_override: str | None = None,
) -> tuple[RaceState, dict[str, Any]]:
    """
    Advance the race by one lap.  Returns (new_state, lap_summary).

    pit_decisions:    list of PitDecision objects for any driver pitting this lap.
    weather_override: when provided (real FastF1 data), skip the stochastic weather
                      model entirely and use the given condition ("DRY"/"DAMP"/"WET").
    """
    pit_decisions = pit_decisions or []
    pit_map = {p.driver: p for p in pit_decisions}

    new_lap = state.current_lap + 1
    laps_after = state.total_laps - new_lap

    # ── Step 1: resolve weather for this lap ─────────────────────────────────
    if weather_override is not None:
        # Real FastF1 weather data supplied — deterministic, no randomness
        new_weather        = weather_override
        new_rain_remaining = 0
        new_damp_remaining = 0
    elif state.rain_laps_remaining > 0:
        # Stochastic model: rain already falling — count down
        new_weather        = "WET"
        new_rain_remaining = state.rain_laps_remaining - 1
        # When rain stops, transition to DAMP
        new_damp_remaining = DAMP_DURATION_LAPS if new_rain_remaining == 0 else state.damp_laps_remaining
    elif state.damp_laps_remaining > 0:
        # Stochastic model: track is drying
        new_weather        = "DAMP"
        new_rain_remaining = 0
        new_damp_remaining = state.damp_laps_remaining - 1
    else:
        # Stochastic model: currently dry — roll for rain (not in the very first laps)
        if new_lap >= RAIN_EARLIEST_LAP and random.random() < RAIN_PROB_PER_LAP:
            duration           = random.randint(RAIN_DURATION_MIN, RAIN_DURATION_MAX)
            new_weather        = "WET"
            new_rain_remaining = duration - 1   # this lap counts as lap 1
            new_damp_remaining = DAMP_DURATION_LAPS
        else:
            new_weather        = "DRY"
            new_rain_remaining = 0
            new_damp_remaining = 0

    # ── Step 2: AI auto-pit (tire cliff only) ────────────────────────────────
    # Explicit pit_decisions (player commands) always take precedence.
    # Weather does NOT trigger automatic pits — drivers stay out until
    # their tires hit the cliff lap, regardless of conditions.
    for drv in state.drivers:
        if drv.driver_code in pit_map or drv.is_retired:
            continue
        cliff     = COMPOUND_CLIFF_LAP[drv.tire.compound]
        threshold = cliff + _pit_stagger(drv.driver_code)  # ±3 lap variation
        if drv.tire.age >= threshold and laps_after >= 5:
            pit_map[drv.driver_code] = PitDecision(
                driver=drv.driver_code,
                lap=new_lap,
                new_compound=_next_compound(drv.tire.compound, laps_after + 1),
            )

    lap_summary: dict[str, Any] = {
        "lap": new_lap,
        "events": [],
        "driver_laps": {},
    }

    # Emit weather-change events for the frontend
    if new_weather == "WET" and state.weather != "WET":
        lap_summary["events"].append({"type": "RAIN_START", "lap": new_lap})
    elif new_weather == "DAMP" and state.weather == "WET":
        lap_summary["events"].append({"type": "RAIN_STOP", "lap": new_lap})
    elif new_weather == "DRY" and state.weather == "DAMP":
        lap_summary["events"].append({"type": "TRACK_DRY", "lap": new_lap})

    # ── Step 3: safety car check ─────────────────────────────────────────────
    if state.sc_laps_remaining > 0:
        # SC already deployed — keep it running
        safety_car       = True
        new_sc_remaining = state.sc_laps_remaining - 1
    else:
        sc_prob = SC_PROB_PER_LAP_FIRST_5 if new_lap <= 5 else SC_PROB_PER_LAP
        if random.random() < sc_prob:
            safety_car       = True
            new_sc_remaining = SC_DURATION_LAPS - 1   # this lap is lap 1
            lap_summary["events"].append({"type": "SAFETY_CAR", "lap": new_lap})
        else:
            safety_car       = False
            new_sc_remaining = 0

    # ── Step 4: process each driver ──────────────────────────────────────────
    updated_drivers: list[DriverState] = []
    pit_results = {}

    for drv in state.drivers:
        if drv.is_retired:
            updated_drivers.append(drv)
            continue

        # Pit stop this lap?
        if drv.driver_code in pit_map:
            pit_result = execute_pit_stop(pit_map[drv.driver_code])
            pit_results[drv.driver_code] = pit_result
            new_tire = pit_result.new_tire
            pit_time_loss = pit_result.total_time_loss
            lap_summary["events"].append(
                {
                    "type": "PIT_STOP",
                    "driver": drv.driver_code,
                    "lap": new_lap,
                    "compound": new_tire.compound.value,
                    "time_loss": round(pit_time_loss, 3),
                    "unsafe_release": pit_result.unsafe_release,
                }
            )
        else:
            new_tire = drv.tire.model_copy(update={"age": drv.tire.age + 1})
            pit_time_loss = 0.0

        # Compute lap time: base pace + tire degradation + weather modifier + noise
        dry_delta  = new_tire.lap_time_delta()
        tire_delta = _weather_delta(new_tire.compound, new_weather, dry_delta)
        base  = drv.base_pace
        noise = random.uniform(-LAP_TIME_NOISE, LAP_TIME_NOISE)

        if safety_car:
            lap_time = base + SC_LAP_TIME_DELTA + noise
        else:
            lap_time = base + tire_delta + noise

        lap_time = max(lap_time, 70.0)  # no unrealistically fast laps

        new_race_time = drv.race_time + lap_time + pit_time_loss
        new_lap_times = drv.lap_times + [round(lap_time, 3)]
        new_pit_laps = drv.pit_laps + ([new_lap] if drv.driver_code in pit_map else [])

        updated_drv = drv.model_copy(
            update={
                "tire": new_tire,
                "last_lap_time": round(lap_time, 3),
                "race_time": round(new_race_time, 3),
                "pit_count": drv.pit_count + (1 if drv.driver_code in pit_map else 0),
                "lap_times": new_lap_times,
                "pit_laps": new_pit_laps,
            }
        )
        updated_drivers.append(updated_drv)

        lap_summary["driver_laps"][drv.driver_code] = {
            "lap_time": round(lap_time, 3),
            "race_time": round(new_race_time, 3),
            "tire_compound": new_tire.compound.value,
            "tire_age": new_tire.age,
            "pit_this_lap": drv.driver_code in pit_map,
        }

    # ── re-order positions by race_time ──────────────────────────────────────
    active = [d for d in updated_drivers if not d.is_retired]
    retired = [d for d in updated_drivers if d.is_retired]
    active_sorted = sorted(active, key=lambda d: d.race_time)
    for pos, drv in enumerate(active_sorted, start=1):
        drv = drv.model_copy(update={"position": pos})
        active_sorted[pos - 1] = drv

    # Rebuild gaps
    new_gaps = []
    for i in range(len(active_sorted) - 1):
        ahead = active_sorted[i]
        behind = active_sorted[i + 1]
        gap = round(behind.race_time - ahead.race_time, 3)
        new_gaps.append(
            GapState(
                ahead_driver=ahead.driver_code,
                behind_driver=behind.driver_code,
                gap_seconds=max(0.0, gap),
            )
        )

    # ── SC gap compression ────────────────────────────────────────────────
    # Under safety car the whole field bunches up: compress each gap by ~40 %
    # per lap, floored at 0.3 s (cars are still single-file, not touching).
    if safety_car:
        compressed = []
        for g in new_gaps:
            compressed.append(
                GapState(
                    ahead_driver=g.ahead_driver,
                    behind_driver=g.behind_driver,
                    gap_seconds=max(0.3, round(g.gap_seconds * 0.6, 3)),
                )
            )
        new_gaps = compressed

    race_complete = new_lap >= state.total_laps

    new_state = state.model_copy(
        update={
            "current_lap":        new_lap,
            "drivers":            active_sorted + retired,
            "gaps":               new_gaps,
            "safety_car_active":  safety_car,
            "sc_laps_remaining":  new_sc_remaining,
            "race_complete":      race_complete,
            "weather":            new_weather,
            "rain_laps_remaining": new_rain_remaining,
            "damp_laps_remaining": new_damp_remaining,
        }
    )

    return new_state, lap_summary


# ── full race runner ──────────────────────────────────────────────────────────

def run_full_simulation(
    state: RaceState,
    strategy_map: dict[str, list[PitDecision]] | None = None,
    verbose: bool = False,
) -> SimulationSummary:
    """
    Run the race from current_lap to total_laps.
    strategy_map: {driver_code: [PitDecision, ...]} for pre-planned strategies.
    """
    strategy_map = strategy_map or {}
    lap_by_lap = []

    while not state.race_complete:
        next_lap = state.current_lap + 1

        # Collect pit decisions for this lap
        lap_pits = []
        for driver, decisions in strategy_map.items():
            for dec in decisions:
                if dec.lap == next_lap:
                    lap_pits.append(dec)

        state, lap_summary = simulate_lap(state, pit_decisions=lap_pits)
        lap_by_lap.append(lap_summary)

        if verbose:
            positions = {
                d.driver_code: (d.position, round(d.last_lap_time, 3))
                for d in state.sorted_drivers()
            }
            print(f"Lap {state.current_lap:3d}/{state.total_laps} | {positions}")

    winner = state.sorted_drivers()[0].driver_code if state.drivers else None
    player_driver = next(iter(strategy_map.keys()), None)
    rival_drivers = list(strategy_map.keys())

    player_pos = None
    rival_pos = None
    if len(rival_drivers) >= 1:
        p = state.driver(rival_drivers[0])
        player_pos = p.position if p else None
    if len(rival_drivers) >= 2:
        r = state.driver(rival_drivers[1])
        rival_pos = r.position if r else None

    return SimulationSummary(
        race_state=state,
        lap_by_lap=lap_by_lap,
        winner=winner,
        player_final_position=player_pos,
        rival_final_position=rival_pos,
    )
