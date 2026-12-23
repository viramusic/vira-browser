import { useCallback, useEffect, useState } from "react";
import { apiFetch } from "@/lib/viraApi";
import type { AuthUser } from "@/lib/auth";

export const PROFILE_MODULES = [
    "topTracks",
    "topArtists",
    "recent",
    "playlists",
    "nowPlaying",
] as const;
export type ProfileModule = (typeof PROFILE_MODULES)[number];

type StoredProfile = { displayName?: string; shown?: ProfileModule[]; avatar?: string | null };

const keyFor = (email?: string | null) =>
    `vira.profile.v1.${(email || "guest").toLowerCase()}`;

function load(email?: string | null): StoredProfile {
    try {
        return JSON.parse(localStorage.getItem(keyFor(email)) || "{}");
    } catch {
        return {};
    }
}

export function saveProfile(
    email: string | null | undefined,
    patch: StoredProfile,
) {
    localStorage.setItem(
        keyFor(email),
        JSON.stringify({ ...load(email), ...patch }),
    );
}

/** Display name and profile layout. The API has no fields for these, so they live on this device. */
export function useProfile(user: AuthUser | null) {
    const [stored, setStored] = useState(() => load(user?.email));
    const update = useCallback(
        (patch: StoredProfile) => {
            saveProfile(user?.email, patch);
            setStored((s) => ({ ...s, ...patch }));
            // The name is saved on the account; this PC keeps a copy so it shows right away.
            const name = patch.displayName?.trim();
            if (name) {
                setAccountName(name);
                void apiFetch("/api/v1/me", {
                    method: "PATCH",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify({ username: name }),
                }).catch((err) =>
                    console.warn(
                        "[Vira] Couldn't save the name to the account:",
                        err,
                    ),
                );
            }
        },
        [user?.email],
    );
    // The picture is saved on the account, so it follows the person to other PCs.
    // This device keeps its address, so it shows right away and while the server can't be reached.
    const [avatar, showAvatar] = useState<string | null>(() => load(user?.email).avatar ?? null);
    const setAvatar = useCallback(
        (url: string | null) => {
            saveProfile(user?.email, { avatar: url });
            showAvatar(url);
        },
        [user?.email],
    );
    const [accountName, setAccountName] = useState<string | null>(null);
    useEffect(() => {
        showAvatar(load(user?.email).avatar ?? null);
        setAccountName(null);
        if (!user?.email) return;
        let live = true;
        apiFetch<{ user: { profileImage?: string | null; username?: string } }>(
            "/api/v1/auth/me",
        )
            .then((r) => {
                if (!live) return;
                setAvatar(r.user.profileImage ?? null);
                setAccountName(r.user.username?.trim() || null);
            })
            .catch(() => {});
        return () => {
            live = false;
        };
    }, [user?.email, setAvatar]);
    const setPicture = useCallback(async (file: File | null) => {
        if (!file) {
            await apiFetch("/api/v1/me/avatar", { method: "DELETE" });
            return setAvatar(null);
        }
        const res = await apiFetch<{ profileImage: string }>(
            "/api/v1/me/avatar",
            {
                method: "PUT",
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ image: await squareJpeg(file) }),
            },
        );
        setAvatar(res.profileImage);
    }, [setAvatar]);
    const handle = user?.name || "listener";
    const displayName = accountName || stored.displayName?.trim() || handle;
    return {
        handle,
        displayName,
        initial: displayName.slice(0, 1).toUpperCase(),
        avatar,
        setPicture,
        shown: (stored.shown ?? []).filter((m) => PROFILE_MODULES.includes(m)),
        update,
    };
}

export type Profile = ReturnType<typeof useProfile>;

/** Crops the middle square and shrinks it to 256px, so uploads stay small. */
async function squareJpeg(file: File): Promise<string> {
    if (!/^image\//.test(file.type)) throw new Error("Pick a picture file");
    const bitmap = await createImageBitmap(file).catch(() => {
        throw new Error("That picture can't be opened");
    });
    const side = Math.min(bitmap.width, bitmap.height);
    const canvas = document.createElement("canvas");
    canvas.width = canvas.height = 256;
    canvas
        .getContext("2d")!
        .drawImage(
            bitmap,
            (bitmap.width - side) / 2,
            (bitmap.height - side) / 2,
            side,
            side,
            0,
            0,
            256,
            256,
        );
    bitmap.close();
    return canvas.toDataURL("image/jpeg", 0.88);
}
