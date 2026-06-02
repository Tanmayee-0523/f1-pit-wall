import random
from pydantic import BaseModel, Field
from models.tire_model import TireCompound, TireState


# Minimum laps before a pit stop is valid under regulations
MIN_LAPS_BEFORE_PIT = 3

# Pit lane time loss bounds (seconds)
PIT_LOSS_MIN = 22.0
PIT_LOSS_MAX = 26.0

# Probability of unsafe release (causing 5-second penalty)
UNSAFE_RELEASE_PROB = 0.02

# Penalty for unsafe release (seconds added to race time)
UNSAFE_RELEASE_PENALTY = 5.0


class PitDecision(BaseModel):
    driver: str
    lap: int
    new_compound: TireCompound
    forced: bool = Field(default=False, description="Pit forced by damage or penalty")


class PitStopResult(BaseModel):
    driver: str
    lap: int
    time_loss: float = Field(description="Total seconds lost in pit lane")
    new_tire: TireState
    unsafe_release: bool = False
    penalty_seconds: float = 0.0

    @property
    def total_time_loss(self) -> float:
        return self.time_loss + self.penalty_seconds


def execute_pit_stop(decision: PitDecision) -> PitStopResult:
    """Simulate a pit stop and return the result."""
    time_loss = random.uniform(PIT_LOSS_MIN, PIT_LOSS_MAX)
    unsafe = random.random() < UNSAFE_RELEASE_PROB
    penalty = UNSAFE_RELEASE_PENALTY if unsafe else 0.0

    return PitStopResult(
        driver=decision.driver,
        lap=decision.lap,
        time_loss=time_loss,
        new_tire=TireState(compound=decision.new_compound, age=0),
        unsafe_release=unsafe,
        penalty_seconds=penalty,
    )
