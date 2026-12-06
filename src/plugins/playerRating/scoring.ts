import { NEGATIVE_FLAGS, RatingCategory, SCALES } from "./categories";
import { DANGER, scoreColor } from "./styles";

export type LookingFor = "mixed" | "games" | "vibes";

export const LOOKING_FOR_LABELS: Record<LookingFor, string> = {
    games: "Good games",
    mixed: "Mixed",
    vibes: "Good vibes"
};

/*
 * How much each 1-10 category counts towards the overall score.
 * Mixed gives every category the same weight. A category that isn't listed counts as 1.
 * Only categories that were actually rated are included, so missing ones never drag a score down.
 */
const WEIGHTS: Record<LookingFor, Record<string, number>> = {
    mixed: {},
    games: { aim: 2, gameSense: 2, comms: 2, nadeLineups: 1.5, friendly: 0.5 },
    vibes: { friendly: 3, comms: 1.5, aim: 0.5, gameSense: 0.5, nadeLineups: 0.5 }
};

export function weightedScore(scores: Record<string, number>, mode: LookingFor): number | null {
    const weights = WEIGHTS[mode] ?? {};
    let total = 0;
    let weightSum = 0;

    for (const { key } of SCALES) {
        const score = scores[key];
        if (typeof score !== "number") continue;
        const weight = weights[key] ?? 1;
        total += score * weight;
        weightSum += weight;
    }

    return weightSum ? total / weightSum : null;
}

/** The negative traits ticked in `flags`. Only traits that currently exist count, so a removed one can't turn anyone red. */
export function negativeTraits(flags: Record<string, boolean>): RatingCategory[] {
    return NEGATIVE_FLAGS.filter(c => flags[c.key]);
}

/**
 * Colour for a player's score. Any negative trait makes it red, whatever the score is and whichever
 * "What are you looking for?" mode is active. Returns undefined when there's nothing to show.
 */
export function displayColor(score: number | null, flags: Record<string, boolean>): string | undefined {
    if (negativeTraits(flags).length) return DANGER;
    return score === null ? undefined : scoreColor(score);
}
