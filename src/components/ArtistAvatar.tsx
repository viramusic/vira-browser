import { mainArtist } from "@/lib/artists";
import { useEffect, useRef, useState } from "react";
import { apiFetch } from "@/lib/viraApi";

const photos = new Map<string, Promise<string>>();
let active = 0;
const waiting: (() => void)[] = [];

async function lookup(name: string) {
    if (active >= 3)
        await new Promise<void>((resolve) => waiting.push(resolve));
    active++;
    try {
        const result = await apiFetch<{ image: string }>(
            "/api/v1/catalog/artist/photo?name=" +
                encodeURIComponent(mainArtist(name)),
        );
        return result.image;
    } finally {
        active--;
        waiting.shift()?.();
    }
}

function photo(name: string) {
    const key = name.trim().toLowerCase();
    let pending = photos.get(key);
    if (!pending) {
        pending = lookup(name).catch(() => {
            photos.delete(key);
            return "";
        });
        photos.set(key, pending);
        if (photos.size > 300) photos.delete(photos.keys().next().value!);
    }
    return pending;
}

export default function ArtistAvatar({
    name,
    image,
    className,
}: {
    name: string;
    image?: string;
    className: string;
}) {
    const ref = useRef<HTMLSpanElement>(null);
    const [loaded, setLoaded] = useState<{ name: string; url: string }>();
    const [failed, setFailed] = useState("");
    const src = image || (loaded?.name === name ? loaded.url : "");
    useEffect(() => {
        if (image || !ref.current || !name.trim()) return;
        let cancelled = false;
        const load = () =>
            photo(name).then((url) => {
                if (!cancelled) setLoaded({ name, url });
            });
        if (typeof IntersectionObserver === "undefined") {
            void load();
            return () => {
                cancelled = true;
            };
        }
        const observer = new IntersectionObserver((entries) => {
            if (!entries.some((e) => e.isIntersecting)) return;
            observer.disconnect();
            void load();
        });
        observer.observe(ref.current);
        return () => {
            cancelled = true;
            observer.disconnect();
        };
    }, [name, image]);
    const initials = name
        .trim()
        .split(/\s+/)
        .slice(0, 2)
        .map((s) => Array.from(s)[0])
        .join("")
        .toUpperCase();
    return (
        <span
            ref={ref}
            aria-hidden="true"
            className={
                "inline-flex shrink-0 aspect-square rounded-full overflow-hidden align-middle items-center justify-center bg-accent-soft text-accent font-semibold " +
                className
            }
        >
            {src && failed !== src ? (
                <img
                    src={src}
                    alt=""
                    className="w-full h-full object-cover"
                    loading="lazy"
                    onError={() => setFailed(src)}
                />
            ) : (
                initials
            )}
        </span>
    );
}
