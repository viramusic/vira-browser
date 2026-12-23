import type { Track } from "@/types";

// Royalty-free placeholder art (picsum) with deterministic seeds for a cohesive look.
const art = (seed: string) =>
    `https://picsum.photos/seed/${encodeURIComponent(seed)}/400/400`;

// Public royalty-free demo audio (SoundHelix). These make the player actually play sound.
const demo = (n: number) =>
    `https://www.soundhelix.com/examples/mp3/SoundHelix-Song-${n}.mp3`;

export const mockTracks: Track[] = [
    {
        id: "t1",
        title: "Midnight Drive",
        artist: "Nova Lane",
        album: "Neon Hours",
        duration: 372,
        cover: art("midnight-drive"),
        liked: true,
        source: demo(1),
    },
    {
        id: "t2",
        title: "Paper Moons",
        artist: "Keira Moss",
        album: "Soft Focus",
        duration: 425,
        cover: art("paper-moons"),
        liked: true,
        source: demo(2),
    },
    {
        id: "t3",
        title: "Afterglow",
        artist: "The Marrow",
        album: "Silver Lines",
        duration: 441,
        cover: art("afterglow"),
        source: demo(3),
    },
    {
        id: "t4",
        title: "Static Bloom",
        artist: "Juniper",
        album: "Glass Garden",
        duration: 349,
        cover: art("static-bloom"),
        liked: true,
        source: demo(4),
    },
    {
        id: "t5",
        title: "Slow Motion",
        artist: "Arlo Finch",
        album: "Daylight",
        duration: 383,
        cover: art("slow-motion"),
        source: demo(5),
    },
    {
        id: "t6",
        title: "Sea Glass",
        artist: "Mina Park",
        album: "Tides",
        duration: 444,
        cover: art("sea-glass"),
        source: demo(6),
    },
    {
        id: "t7",
        title: "Echoes",
        artist: "Lowland",
        album: "Hollow",
        duration: 328,
        cover: art("echoes-track"),
        source: demo(7),
    },
    {
        id: "t8",
        title: "Golden Hour",
        artist: "Soleil",
        album: "Warmth",
        duration: 307,
        cover: art("golden-hour"),
        source: demo(8),
    },
    {
        id: "t9",
        title: "No Signal",
        artist: "Vanta",
        album: "Mono",
        duration: 398,
        cover: art("no-signal"),
        source: demo(9),
    },
    {
        id: "t10",
        title: "Lullaby for Machines",
        artist: "Cinder & Co.",
        album: "Quiet Parts",
        duration: 327,
        cover: art("lullaby-machines"),
        source: demo(10),
    },
];
