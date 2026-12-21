/** Names that contain a comma, "&", "and" or "x" but are one artist, so they aren't split. */
const WHOLE = [
  "tyler, the creator",
  "earth, wind & fire",
  "crosby, stills, nash & young",
  "crosby, stills & nash",
  "simon & garfunkel",
  "hall & oates",
  "daryl hall & john oates",
  "mumford & sons",
  "chase & status",
  "florence + the machine",
  "brooks & dunn",
  "big & rich",
  "dan + shay",
  "she & him",
  "kool & the gang",
  "nico & vinz",
  "sam & dave",
  "peaches & herb",
  "ashford & simpson",
  "ike & tina turner",
  "marina and the diamonds",
  "x ambassadors",
  "malcolm x",
];

const SEPARATORS = /\s*(?:,|;|\s&\s|\s\+\s|\sx\s|\s×\s|\sfeat\.?\s|\sft\.?\s|\sfeaturing\s|\swith\s|\svs\.?\s)\s*/i;

/** "Drake, Future & Lil Wayne" → ["Drake", "Future", "Lil Wayne"]. One artist comes back as itself. */
export function splitArtists(name: string): string[] {
  const text = (name || "").trim();
  if (!text) return [];
  // Keep known multi-word names in one piece by swapping them for placeholders first.
  const kept: string[] = [];
  let masked = text;
  for (const whole of WHOLE) {
    const at = masked.toLowerCase().indexOf(whole);
    if (at >= 0) {
      kept.push(masked.slice(at, at + whole.length));
      masked = masked.slice(0, at) + `\u0000${kept.length - 1}\u0000` + masked.slice(at + whole.length);
    }
  }
  const parts = masked
    .split(SEPARATORS)
    .map((p) => p.replace(/\u0000(\d+)\u0000/g, (_, i) => kept[Number(i)]).trim())
    .filter(Boolean);
  return [...new Set(parts)];
}

/** The first, main artist: the one an artist page or photo should be for. */
export const mainArtist = (name: string) => splitArtists(name)[0] ?? name;
