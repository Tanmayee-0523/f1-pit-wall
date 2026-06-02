export interface CircuitMeta {
  flag: string;
  country: string;
  trackLengthKm: number;
  laps: number;
  corners: number;
  firstGP: number;
  lapRecord?: string;
  lapRecordHolder?: string;
}

/**
 * Keys are the FastF1 `Location` field values (lowercased).
 * Run `GET /api/races?season=2023` → races[].location to see what FastF1 returns.
 */
const CIRCUIT_META: Record<string, CircuitMeta> = {
  // Bahrain — FastF1 location: "Sakhir"
  sakhir: {
    flag: "🇧🇭", country: "Bahrain",
    trackLengthKm: 5.412, laps: 57, corners: 15, firstGP: 2004,
    lapRecord: "1:31.447", lapRecordHolder: "De Vries",
  },
  // Saudi Arabia — FastF1 location: "Jeddah"
  jeddah: {
    flag: "🇸🇦", country: "Saudi Arabia",
    trackLengthKm: 6.174, laps: 50, corners: 27, firstGP: 2021,
    lapRecord: "1:30.734", lapRecordHolder: "Leclerc",
  },
  // Australia — FastF1 location: "Melbourne"
  melbourne: {
    flag: "🇦🇺", country: "Australia",
    trackLengthKm: 5.278, laps: 58, corners: 16, firstGP: 1996,
    lapRecord: "1:20.235", lapRecordHolder: "Leclerc",
  },
  // Azerbaijan — FastF1 location: "Baku"
  baku: {
    flag: "🇦🇿", country: "Azerbaijan",
    trackLengthKm: 6.003, laps: 51, corners: 20, firstGP: 2016,
    lapRecord: "1:43.009", lapRecordHolder: "Verstappen",
  },
  // USA (Miami) — FastF1 location: "Miami"
  miami: {
    flag: "🇺🇸", country: "USA",
    trackLengthKm: 5.412, laps: 57, corners: 19, firstGP: 2022,
    lapRecord: "1:29.708", lapRecordHolder: "Verstappen",
  },
  // Italy (Imola) — FastF1 location: "Imola"
  imola: {
    flag: "🇮🇹", country: "Italy",
    trackLengthKm: 4.909, laps: 63, corners: 19, firstGP: 1980,
    lapRecord: "1:15.484", lapRecordHolder: "Verstappen",
  },
  // Monaco — FastF1 location: "Monaco"
  monaco: {
    flag: "🇲🇨", country: "Monaco",
    trackLengthKm: 3.337, laps: 78, corners: 19, firstGP: 1950,
    lapRecord: "1:12.909", lapRecordHolder: "Leclerc",
  },
  // Spain — FastF1 location: "Barcelona"
  barcelona: {
    flag: "🇪🇸", country: "Spain",
    trackLengthKm: 4.657, laps: 66, corners: 16, firstGP: 1991,
    lapRecord: "1:18.149", lapRecordHolder: "Verstappen",
  },
  // Canada — FastF1 location: "Montréal"
  montreal: {
    flag: "🇨🇦", country: "Canada",
    trackLengthKm: 4.361, laps: 70, corners: 14, firstGP: 1978,
    lapRecord: "1:13.078", lapRecordHolder: "Bottas",
  },
  // Austria — FastF1 location: "Spielberg"
  spielberg: {
    flag: "🇦🇹", country: "Austria",
    trackLengthKm: 4.318, laps: 71, corners: 10, firstGP: 1970,
    lapRecord: "1:05.619", lapRecordHolder: "Verstappen",
  },
  // UK — FastF1 location: "Silverstone"
  silverstone: {
    flag: "🇬🇧", country: "Great Britain",
    trackLengthKm: 5.891, laps: 52, corners: 18, firstGP: 1950,
    lapRecord: "1:27.097", lapRecordHolder: "Hamilton",
  },
  // Hungary — FastF1 location: "Budapest"
  budapest: {
    flag: "🇭🇺", country: "Hungary",
    trackLengthKm: 4.381, laps: 70, corners: 14, firstGP: 1986,
    lapRecord: "1:16.627", lapRecordHolder: "Hamilton",
  },
  // Belgium — FastF1 location: "Spa-Francorchamps"
  "spa-francorchamps": {
    flag: "🇧🇪", country: "Belgium",
    trackLengthKm: 7.004, laps: 44, corners: 19, firstGP: 1950,
    lapRecord: "1:46.286", lapRecordHolder: "Bottas",
  },
  // Netherlands — FastF1 location: "Zandvoort"
  zandvoort: {
    flag: "🇳🇱", country: "Netherlands",
    trackLengthKm: 4.259, laps: 72, corners: 14, firstGP: 1952,
    lapRecord: "1:11.097", lapRecordHolder: "Verstappen",
  },
  // Italy (Monza) — FastF1 location: "Monza"
  monza: {
    flag: "🇮🇹", country: "Italy",
    trackLengthKm: 5.793, laps: 53, corners: 11, firstGP: 1950,
    lapRecord: "1:21.046", lapRecordHolder: "Barrichello",
  },
  // Singapore — FastF1 location: "Marina Bay"
  "marina bay": {
    flag: "🇸🇬", country: "Singapore",
    trackLengthKm: 5.063, laps: 62, corners: 23, firstGP: 2008,
    lapRecord: "1:35.867", lapRecordHolder: "Leclerc",
  },
  // Japan — FastF1 location: "Suzuka"
  suzuka: {
    flag: "🇯🇵", country: "Japan",
    trackLengthKm: 5.807, laps: 53, corners: 18, firstGP: 1987,
    lapRecord: "1:30.983", lapRecordHolder: "Hamilton",
  },
  // Qatar — FastF1 location: "Lusail"
  lusail: {
    flag: "🇶🇦", country: "Qatar",
    trackLengthKm: 5.419, laps: 57, corners: 16, firstGP: 2021,
    lapRecord: "1:24.319", lapRecordHolder: "Verstappen",
  },
  // USA (COTA) — FastF1 location: "Austin"
  austin: {
    flag: "🇺🇸", country: "USA",
    trackLengthKm: 5.513, laps: 56, corners: 20, firstGP: 2012,
    lapRecord: "1:36.169", lapRecordHolder: "Leclerc",
  },
  // Mexico — FastF1 location: "Mexico City"
  "mexico city": {
    flag: "🇲🇽", country: "Mexico",
    trackLengthKm: 4.304, laps: 71, corners: 17, firstGP: 1963,
    lapRecord: "1:17.774", lapRecordHolder: "Bottas",
  },
  // Brazil — FastF1 location: "São Paulo"
  "são paulo": {
    flag: "🇧🇷", country: "Brazil",
    trackLengthKm: 4.309, laps: 71, corners: 15, firstGP: 1973,
    lapRecord: "1:10.540", lapRecordHolder: "Verstappen",
  },
  // Las Vegas — FastF1 location: "Las Vegas"
  "las vegas": {
    flag: "🇺🇸", country: "USA",
    trackLengthKm: 6.201, laps: 50, corners: 17, firstGP: 2023,
    lapRecord: "1:35.490", lapRecordHolder: "Leclerc",
  },
  // Abu Dhabi — FastF1 location: "Yas Island"
  "yas island": {
    flag: "🇦🇪", country: "Abu Dhabi",
    trackLengthKm: 5.281, laps: 58, corners: 16, firstGP: 2009,
    lapRecord: "1:26.103", lapRecordHolder: "Verstappen",
  },
  // China — FastF1 location: "Shanghai"
  shanghai: {
    flag: "🇨🇳", country: "China",
    trackLengthKm: 5.451, laps: 56, corners: 16, firstGP: 2004,
    lapRecord: "1:32.238", lapRecordHolder: "Räikkönen",
  },
};

/** Strip diacritics: "Montréal" → "montreal", "São Paulo" → "sao paulo" */
function ascii(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .trim();
}

export function getCircuitMeta(location: string): CircuitMeta | null {
  const key = ascii(location);

  // Exact match (after normalisation)
  for (const [k, v] of Object.entries(CIRCUIT_META)) {
    if (ascii(k) === key) return v;
  }

  // Partial match — handles "Marina Bay Street Circuit" → "marina bay"
  for (const [k, v] of Object.entries(CIRCUIT_META)) {
    const nk = ascii(k);
    if (key.includes(nk) || nk.includes(key)) return v;
  }

  return null;
}
