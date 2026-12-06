import * as DataStore from "@api/DataStore";
import { useEffect, useState } from "@webpack/common";

import { settings } from "./settings";

/** Where ratings used to be stored, before they moved into the settings. Only read, to migrate. */
const LEGACY_STORE_KEY = "PlayerRating_v1";
const MAX_NOTE_LENGTH = 500;

export interface PlayerRating {
    userId: string;
    name: string;
    avatarUrl: string | null;
    scores: Record<string, number>;
    flags: Record<string, boolean>;
    note: string;
    createdAt: number;
    updatedAt: number;
}

export interface RatingTarget {
    id: string;
    name: string;
    avatarUrl?: string | null;
}

export interface RatingData {
    scores: Record<string, number>;
    flags: Record<string, boolean>;
    note: string;
}

const ratings = new Map<string, PlayerRating>();
const listeners = new Set<() => void>();

let loadPromise: Promise<void> | null = null;
/** What the settings held the last time we read or wrote them, to notice outside changes. */
let lastSerialized = "";

function sanitize(raw: any): PlayerRating | null {
    if (!raw || typeof raw !== "object") return null;
    if (typeof raw.userId !== "string" || !/^\d{15,25}$/.test(raw.userId)) return null;

    const scores: Record<string, number> = {};
    if (raw.scores && typeof raw.scores === "object") {
        for (const [key, value] of Object.entries(raw.scores)) {
            const n = Number(value);
            if (Number.isInteger(n) && n >= 1 && n <= 10) scores[key] = n;
        }
    }

    const flags: Record<string, boolean> = {};
    if (raw.flags && typeof raw.flags === "object") {
        for (const [key, value] of Object.entries(raw.flags)) {
            if (value === true) flags[key] = true;
        }
    }

    const now = Date.now();
    return {
        userId: raw.userId,
        name: typeof raw.name === "string" && raw.name ? raw.name.slice(0, 64) : raw.userId,
        // Only Discord's CDN is accepted, so an imported file can't make Discord load images from elsewhere.
        avatarUrl: typeof raw.avatarUrl === "string" && raw.avatarUrl.startsWith("https://cdn.discordapp.com/") ? raw.avatarUrl : null,
        scores,
        flags,
        note: typeof raw.note === "string" ? raw.note.slice(0, MAX_NOTE_LENGTH) : "",
        createdAt: Number.isFinite(raw.createdAt) ? raw.createdAt : now,
        updatedAt: Number.isFinite(raw.updatedAt) ? raw.updatedAt : now
    };
}

function readSettingsRatings(): Record<string, unknown> {
    const data = (settings.plain as any).ratingsData;
    return data && typeof data === "object" ? data : {};
}

function loadFromSettings() {
    const data = readSettingsRatings();
    lastSerialized = JSON.stringify(data);

    ratings.clear();
    for (const raw of Object.values(data)) {
        const rating = sanitize(raw);
        if (rating) ratings.set(rating.userId, rating);
    }
}

function writeToSettings() {
    const snapshot = Object.fromEntries(ratings);
    lastSerialized = JSON.stringify(snapshot);
    settings.store.ratingsData = snapshot;
}

/**
 * Picks up changes made outside this plugin while it was running, such as a cloud sync or an imported
 * settings backup. Without this, the next save would overwrite them with older in-memory data.
 */
function syncFromSettings() {
    if (JSON.stringify(readSettingsRatings()) === lastSerialized) return;
    loadFromSettings();
    emit();
}

/** One-time move of ratings saved by earlier versions (in a browser database) into the settings. */
async function migrateLegacyRatings() {
    const legacy = await DataStore.get<Record<string, unknown>>(LEGACY_STORE_KEY);

    if (legacy && typeof legacy === "object") {
        let changed = false;
        for (const raw of Object.values(legacy)) {
            const incoming = sanitize(raw);
            if (!incoming) continue;
            const current = ratings.get(incoming.userId);
            if (current && current.updatedAt >= incoming.updatedAt) continue;
            ratings.set(incoming.userId, incoming);
            changed = true;
        }
        if (changed) writeToSettings();
    }

    // The old copy is left where it is, untouched, in case you ever need to go back.
    settings.store.ratingsMigrated = true;
}

export function ensureLoaded() {
    loadPromise ??= (async () => {
        try {
            loadFromSettings();
            if (!(settings.plain as any).ratingsMigrated) await migrateLegacyRatings();
        } catch (err) {
            // If the old database couldn't be read, the flag stays unset so the move is tried again next start
            console.error("[PlayerRating] Failed to load saved ratings:", err);
        }
        emit();
    })();
    return loadPromise;
}

/** Calls `listener` whenever ratings load or change. Returns an unsubscribe function. */
export function subscribe(listener: () => void) {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
}

function emit() {
    for (const listener of listeners) listener();
}

function persist() {
    writeToSettings();
    emit();
}

export function getRating(userId: string): PlayerRating | undefined {
    return ratings.get(userId);
}

export function isEmptyRating(data: RatingData) {
    return !Object.keys(data.scores).length && !Object.values(data.flags).some(Boolean) && !data.note.trim();
}

/** Saves a rating. A rating with nothing filled in removes the entry instead. */
export async function saveRating(target: RatingTarget, data: RatingData): Promise<"saved" | "removed"> {
    await ensureLoaded();
    syncFromSettings();

    if (isEmptyRating(data)) {
        ratings.delete(target.id);
        persist();
        return "removed";
    }

    const existing = ratings.get(target.id);
    const now = Date.now();
    ratings.set(target.id, {
        userId: target.id,
        name: target.name.slice(0, 64),
        avatarUrl: target.avatarUrl ?? existing?.avatarUrl ?? null,
        scores: { ...data.scores },
        flags: Object.fromEntries(Object.entries(data.flags).filter(([, v]) => v)),
        note: data.note.trim().slice(0, MAX_NOTE_LENGTH),
        createdAt: existing?.createdAt ?? now,
        updatedAt: now
    });
    persist();
    return "saved";
}

export async function deleteRating(userId: string) {
    await ensureLoaded();
    syncFromSettings();
    if (ratings.delete(userId)) persist();
}

export function exportRatings() {
    return JSON.stringify({ version: 1, ratings: [...ratings.values()] }, null, 2);
}

/** Merges ratings from an export. Newer entries win. Returns how many were added or updated. */
export async function importRatings(json: string): Promise<number> {
    await ensureLoaded();
    syncFromSettings();

    let parsed: any;
    try {
        parsed = JSON.parse(json);
    } catch {
        throw new Error("That isn't valid JSON.");
    }

    const entries: unknown[] = Array.isArray(parsed) ? parsed : parsed?.ratings;
    if (!Array.isArray(entries)) throw new Error("No ratings found in that data.");

    let changed = 0;
    for (const raw of entries) {
        const incoming = sanitize(raw);
        if (!incoming) continue;
        const current = ratings.get(incoming.userId);
        if (current && current.updatedAt >= incoming.updatedAt) continue;
        ratings.set(incoming.userId, incoming);
        changed++;
    }

    if (changed) persist();
    return changed;
}

/** Re-renders the calling component whenever ratings change, and returns them. */
export function useRatings(): PlayerRating[] {
    const [, setTick] = useState(0);

    useEffect(() => {
        const listener = () => setTick(n => n + 1);
        listeners.add(listener);
        ensureLoaded().then(listener);
        return () => { listeners.delete(listener); };
    }, []);

    return [...ratings.values()];
}
