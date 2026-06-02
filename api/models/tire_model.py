from enum import Enum
from pydantic import BaseModel, Field


class TireCompound(str, Enum):
    SOFT = "SOFT"
    MEDIUM = "MEDIUM"
    HARD = "HARD"
    INTERMEDIATE = "INTERMEDIATE"
    WET = "WET"


# Base pace delta vs medium (seconds per lap)
COMPOUND_BASE_DELTA: dict[TireCompound, float] = {
    TireCompound.SOFT: -0.5,
    TireCompound.MEDIUM: 0.0,
    TireCompound.HARD: 0.4,
    TireCompound.INTERMEDIATE: 3.0,
    TireCompound.WET: 6.0,
}

# Degradation rate (seconds of lap time added per lap on tire)
COMPOUND_DEG_RATE: dict[TireCompound, float] = {
    TireCompound.SOFT: 0.085,
    TireCompound.MEDIUM: 0.048,
    TireCompound.HARD: 0.025,
    TireCompound.INTERMEDIATE: 0.060,
    TireCompound.WET: 0.040,
}

# Lap at which the performance cliff hits (sharp degradation increase)
COMPOUND_CLIFF_LAP: dict[TireCompound, int] = {
    TireCompound.SOFT: 18,
    TireCompound.MEDIUM: 28,
    TireCompound.HARD: 40,
    TireCompound.INTERMEDIATE: 22,
    TireCompound.WET: 30,
}

# Multiplier applied to deg rate after the cliff
CLIFF_MULTIPLIER = 2.4


class TireState(BaseModel):
    compound: TireCompound
    age: int = Field(default=0, ge=0, description="Laps on this set of tires")

    def lap_time_delta(self) -> float:
        """Return seconds added to base lap time due to compound and wear."""
        base = COMPOUND_BASE_DELTA[self.compound]
        rate = COMPOUND_DEG_RATE[self.compound]
        cliff = COMPOUND_CLIFF_LAP[self.compound]

        if self.age <= cliff:
            wear_penalty = rate * self.age
        else:
            # Linear up to cliff, then accelerated beyond
            wear_penalty = rate * cliff + rate * CLIFF_MULTIPLIER * (self.age - cliff)

        return base + wear_penalty

    def is_past_cliff(self) -> bool:
        return self.age > COMPOUND_CLIFF_LAP[self.compound]
