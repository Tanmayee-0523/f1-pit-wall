from __future__ import annotations
from pydantic import BaseModel, Field
from models.tire_model import TireState, TireCompound
from models.gap_model import GapState


class DriverState(BaseModel):
    driver_code: str = Field(description="3-letter driver code e.g. VER")
    position: int
    race_time: float = Field(description="Cumulative race time in seconds")
    last_lap_time: float = Field(description="Most recent lap time in seconds")
    # Stable reference pace on fresh medium tires — never updated mid-race so
    # Safety Car laps don't corrupt the base estimate.
    base_pace: float = Field(description="Theoretical lap time on fresh medium tires")
    tire: TireState
    pit_count: int = 0
    is_retired: bool = False
    dnf_reason: str | None = None
    lap_times: list[float] = Field(default_factory=list)
    pit_laps: list[int] = Field(default_factory=list)


class RaceState(BaseModel):
    season: int
    round_number: int
    circuit_name: str
    total_laps: int
    current_lap: int = 0
    drivers: list[DriverState] = Field(default_factory=list)
    gaps: list[GapState] = Field(default_factory=list)
    safety_car_active: bool = False
    sc_laps_remaining: int = 0   # counts down each lap; SC ends when 0
    vsc_active: bool = False     # Virtual Safety Car
    race_complete: bool = False
    # ── Weather ───────────────────────────────────────────────────────────
    # "DRY" | "DAMP" | "WET"
    weather: str = "DRY"
    rain_laps_remaining: int = 0   # laps of active rain left (WET phase)
    damp_laps_remaining: int = 0   # laps of drying track left (DAMP phase)

    def driver(self, code: str) -> DriverState | None:
        return next((d for d in self.drivers if d.driver_code == code), None)

    def sorted_drivers(self) -> list[DriverState]:
        """Return drivers sorted by position."""
        return sorted(self.drivers, key=lambda d: d.position)

    def gap_between(self, ahead: str, behind: str) -> GapState | None:
        return next(
            (
                g
                for g in self.gaps
                if g.ahead_driver == ahead and g.behind_driver == behind
            ),
            None,
        )

    def laps_remaining(self) -> int:
        return self.total_laps - self.current_lap


class RaceConfig(BaseModel):
    """Initial configuration for starting a simulation."""

    season: int
    round_number: int
    player_driver: str = Field(description="Driver code the player controls")
    rival_driver: str = Field(description="Driver the AI strategist controls")
    use_real_starting_grid: bool = True
    starting_compound: TireCompound = TireCompound.MEDIUM


class SimulationSummary(BaseModel):
    race_state: RaceState
    lap_by_lap: list[dict] = Field(default_factory=list)
    winner: str | None = None
    player_final_position: int | None = None
    rival_final_position: int | None = None
