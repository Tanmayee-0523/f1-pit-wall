export interface Race {
  round: number;
  name: string;
  country: string;
  location: string;
  date: string;
  format: string;
}

export interface Driver {
  driver_number: string;
  abbreviation: string;
  full_name: string;
  team: string;
  team_color: string;
}

export interface SeasonRaces {
  season: number;
  races: Race[];
}

export type Difficulty = "easy" | "medium" | "hard";

export interface SetupConfig {
  season: number;
  race: Race;
  driver: Driver;
  difficulty: Difficulty;
  rivalTeams: string[];
}
