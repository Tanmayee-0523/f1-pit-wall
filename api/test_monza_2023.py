"""
Terminal smoke test: simulates the 2023 Italian GP (Monza) lap-by-lap
and prints position + gap updates. Run from the /api directory:

    python test_monza_2023.py
"""
import os
import sys

# Make sure the api directory is on the path when run directly
sys.path.insert(0, os.path.dirname(__file__))

import fastf1
from services.fastf1_service import get_race_data
from services.simulation_engine import build_initial_state, run_full_simulation
from models.pit_stop_model import PitDecision
from models.tire_model import TireCompound

CACHE_DIR = os.path.join(os.path.dirname(__file__), "cache")
os.makedirs(CACHE_DIR, exist_ok=True)
fastf1.Cache.enable_cache(CACHE_DIR)

SEASON = 2023
ROUND = 15  # Italian GP — Monza


def main():
    print(f"\n{'='*60}")
    print(f"  F1 Pit Wall — {SEASON} Monza Simulation Smoke Test")
    print(f"{'='*60}\n")

    print("Loading FastF1 race data (may download on first run)…")
    try:
        race_data = get_race_data(SEASON, ROUND)
    except Exception as e:
        print(f"[WARNING] Could not load real FastF1 data: {e}")
        print("Falling back to synthetic grid.\n")
        race_data = None

    # Build starting grid from real data or use synthetic fallback
    if race_data:
        total_laps = race_data["total_laps"]
        print(f"Event: {race_data['event_name']} | Total laps: {total_laps}\n")

        drivers_raw = race_data["drivers"]
        grid = []
        for abbr, info in list(drivers_raw.items())[:10]:  # top 10 only for test
            laps = info["laps"]
            valid_times = [l["lap_time"] for l in laps if l["lap_time"] and 70 < l["lap_time"] < 110]
            base_time = (sum(valid_times) / len(valid_times)) if valid_times else 83.0
            first_compound = next(
                (l["compound"] for l in laps if l["compound"] and l["compound"] in ("SOFT", "MEDIUM", "HARD")),
                "MEDIUM",
            )
            grid.append({
                "driver": info["abbreviation"] or abbr,
                "base_lap_time": round(base_time, 3),
                "compound": first_compound,
            })
        # Sort by first lap position
        grid.sort(key=lambda x: x["base_lap_time"])
    else:
        total_laps = 53
        grid = [
            {"driver": "VER", "base_lap_time": 81.9, "compound": "SOFT"},
            {"driver": "LEC", "base_lap_time": 82.1, "compound": "SOFT"},
            {"driver": "SAI", "base_lap_time": 82.3, "compound": "SOFT"},
            {"driver": "HAM", "base_lap_time": 82.5, "compound": "MEDIUM"},
            {"driver": "NOR", "base_lap_time": 82.6, "compound": "MEDIUM"},
            {"driver": "ALO", "base_lap_time": 82.8, "compound": "HARD"},
            {"driver": "RUS", "base_lap_time": 83.0, "compound": "MEDIUM"},
            {"driver": "PER", "base_lap_time": 83.2, "compound": "SOFT"},
            {"driver": "STR", "base_lap_time": 83.5, "compound": "HARD"},
            {"driver": "GAS", "base_lap_time": 83.7, "compound": "MEDIUM"},
        ]

    print(f"Starting grid ({len(grid)} cars):")
    for i, g in enumerate(grid, 1):
        print(f"  P{i:2d}  {g['driver']:<4s} {g['base_lap_time']:.3f}s  [{g['compound']}]")

    state = build_initial_state(
        season=SEASON,
        round_number=ROUND,
        circuit_name="Monza",
        total_laps=total_laps,
        starting_grid=grid,
    )

    # Example pre-planned strategies
    driver_codes = [g["driver"] for g in grid]
    strategy_map = {}
    if len(driver_codes) >= 1:
        strategy_map[driver_codes[0]] = [
            PitDecision(driver=driver_codes[0], lap=20, new_compound=TireCompound.MEDIUM),
        ]
    if len(driver_codes) >= 2:
        strategy_map[driver_codes[1]] = [
            PitDecision(driver=driver_codes[1], lap=25, new_compound=TireCompound.HARD),
        ]

    print(f"\nRunning {total_laps}-lap simulation…\n")
    summary = run_full_simulation(state, strategy_map=strategy_map, verbose=True)

    print(f"\n{'='*60}")
    print("  FINAL CLASSIFICATION")
    print(f"{'='*60}")
    print(f"{'Pos':<5}{'Driver':<8}{'Race Time':<14}{'Pits':<6}{'Final Compound'}")
    print("-" * 50)
    for drv in summary.race_state.sorted_drivers():
        mins = int(drv.race_time // 60)
        secs = drv.race_time % 60
        print(
            f"P{drv.position:<4}{drv.driver_code:<8}{mins}:{secs:06.3f}      "
            f"{drv.pit_count:<6}{drv.tire.compound.value}"
        )

    print(f"\nRace winner: {summary.winner}")
    print("Simulation complete.\n")


if __name__ == "__main__":
    main()
