from fastapi import APIRouter, HTTPException
from pydantic import BaseModel, Field
from models.race_state import RaceConfig, SimulationSummary
from models.tire_model import TireCompound
from models.pit_stop_model import PitDecision
from services.simulation_engine import build_initial_state, run_full_simulation

router = APIRouter()


class StartGridEntry(BaseModel):
    driver: str
    base_lap_time: float = Field(description="Representative lap time in seconds")
    compound: TireCompound = TireCompound.MEDIUM


class RunSimulationRequest(BaseModel):
    season: int
    round_number: int
    circuit_name: str
    total_laps: int
    starting_grid: list[StartGridEntry] = Field(
        description="Ordered grid (index 0 = P1)"
    )
    strategy: dict[str, list[PitDecision]] = Field(
        default_factory=dict,
        description="Pre-planned pit strategies per driver",
    )


class SimulateLapRequest(BaseModel):
    race_state: dict = Field(description="Serialised RaceState JSON")
    pit_decisions: list[PitDecision] = Field(default_factory=list)


@router.post("/simulate/run", response_model=SimulationSummary)
async def run_simulation(req: RunSimulationRequest):
    """Run a full race simulation from a starting grid and strategy map."""
    try:
        grid = [
            {"driver": e.driver, "base_lap_time": e.base_lap_time, "compound": e.compound}
            for e in req.starting_grid
        ]
        state = build_initial_state(
            season=req.season,
            round_number=req.round_number,
            circuit_name=req.circuit_name,
            total_laps=req.total_laps,
            starting_grid=grid,
        )
        summary = run_full_simulation(state, strategy_map=req.strategy)
        return summary
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e))


@router.post("/simulate/lap")
async def simulate_single_lap(req: SimulateLapRequest):
    """
    Advance a race by exactly one lap.  Useful for the live game loop
    where the frontend sends the current state and receives the next state.
    """
    from models.race_state import RaceState
    from services.simulation_engine import simulate_lap

    try:
        state = RaceState.model_validate(req.race_state)
        new_state, lap_summary = simulate_lap(state, pit_decisions=req.pit_decisions)
        return {"race_state": new_state.model_dump(), "lap_summary": lap_summary}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))
