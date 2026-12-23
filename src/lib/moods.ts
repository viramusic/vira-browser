import type { Track, WaveConfig } from "@/types";
import { searchJamendoTracks } from "@/lib/viraApi";

type Mood = Exclude<WaveConfig["style"], "auto">;

/** Songs that set each mood. A few are played first, and Smart Queue carries on with ones like them. */
const STARTERS: Record<Mood, string[]> = {
  chill: ["Sunset Lover Petit Biscuit", "Coffee Miguel", "Pink + White Frank Ocean", "Apocalypse Cigarettes After Sex", "Best Part Daniel Caesar", "Redbone Childish Gambino", "Get You Daniel Caesar", "Sweater Weather The Neighbourhood", "Electric Feel MGMT", "Location Khalid"],
  energetic: ["Titanium David Guetta", "Can't Hold Us Macklemore", "Don't Start Now Dua Lipa", "Levels Avicii", "Blinding Lights The Weeknd", "Stronger Kanye West", "Animals Martin Garrix", "Mr. Brightside The Killers", "HUMBLE. Kendrick Lamar", "Uptown Funk Mark Ronson"],
  focus: ["Awake Tycho", "A Walk Tycho", "Intro The xx", "Kiara Bonobo", "Cirrus Bonobo", "Open Eye Signal Jon Hopkins", "Nuvole Bianche Ludovico Einaudi", "Says Nils Frahm", "Resonance HOME", "Near Light Olafur Arnalds"],
  melancholic: ["Skinny Love Bon Iver", "when the party's over Billie Eilish", "Fade Into You Mazzy Star", "Motion Sickness Phoebe Bridgers", "Someone Like You Adele", "Liability Lorde", "Video Games Lana Del Rey", "Creep Radiohead", "Exile Taylor Swift", "Holocene Bon Iver"],
};
const COUNT = 6;

/** A handful of songs for the mood, in a different order each time. */
export async function moodTracks(mood: Mood): Promise<Track[]> {
  const songs = [...STARTERS[mood]];
  for (let i = songs.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [songs[i], songs[j]] = [songs[j], songs[i]];
  }
  const found = await Promise.all(songs.slice(0, COUNT).map((q) => searchJamendoTracks(q, 1).catch(() => [] as Track[])));
  return found.flat();
}
