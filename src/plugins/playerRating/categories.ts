export type CategoryKind = "scale" | "flag";

export interface RatingCategory {
    key: string;
    label: string;
    kind: CategoryKind;
    description: string;
    /** Scales only: what each score means. Index 0 is a score of 1, index 9 is a score of 10. */
    levels?: string[];
    /** Check marks only: whether ticking it is a good or a bad thing. */
    tone?: "positive" | "negative";
}

/*
 * To change what can be rated, edit this list.
 *   kind "scale" -> slider from 1 to 10 (needs exactly 10 `levels`)
 *   kind "flag"  -> simple check mark (needs a `tone`)
 * Keep each `key` stable: it is what saved ratings are stored under.
 */
export const CATEGORIES: RatingCategory[] = [
    {
        key: "aim", label: "Aim", kind: "scale", description: "Mechanical skill and accuracy",
        levels: ["Storm trooper", "Can't hit a barn", "Spray and pray", "Below average", "Average", "Decent", "Solid", "Sharp", "Cracked", "God like"]
    },
    {
        key: "gameSense", label: "Game Sense", kind: "scale", description: "Positioning, decisions and map awareness",
        levels: ["New born", "Walks into everything", "Often out of position", "Slow to react", "Average", "Reads the game", "Smart rotations", "Always one step ahead", "Plays like a coach", "Faceit LVL 10"]
    },
    {
        key: "nadeLineups", label: "Nade line ups", kind: "scale", description: "Knowledge and execution of grenade and utility line ups",
        levels: ["What's a nade?", "Throws at random", "Only the basics", "Hit and miss", "Average", "Knows the staples", "Reliable line ups", "Full utility book", "Pixel perfect", "Utility god"]
    },
    {
        key: "comms", label: "Comms", kind: "scale", description: "How useful and clear their communication is",
        levels: ["Mutism", "Barely speaks", "Vague callouts", "Hit and miss", "Average", "Clear and useful", "Solid callouts", "Sharp and concise", "In-game leader", "Pro callouts"]
    },
    {
        key: "friendly", label: "Friendly", kind: "scale", description: "How pleasant they are to play with",
        levels: ["Toxic", "Hostile", "Rude", "Grumpy", "Average", "Polite", "Pleasant", "Great vibes", "Welcoming", "Affable"]
    },

    { key: "teacher", label: "Teacher", kind: "flag", tone: "positive", description: "Happy to explain and help others improve" },
    { key: "knowledgeable", label: "Knowledgeable", kind: "flag", tone: "positive", description: "Knows the game inside out" },
    { key: "teamLeader", label: "Team Leader", kind: "flag", tone: "positive", description: "Keeps the team organised and focused" },

    { key: "annoying", label: "Annoying", kind: "flag", tone: "negative", description: "Gets on your nerves" },
    { key: "trolling", label: "Trolling", kind: "flag", tone: "negative", description: "Deliberately ruins games" },
    { key: "slow", label: "Slow", kind: "flag", tone: "negative", description: "Takes forever to get going or make decisions" },
    { key: "afkALot", label: "AFK a lot", kind: "flag", tone: "negative", description: "Often away from the keyboard mid-game" },
    { key: "loud", label: "Loud", kind: "flag", tone: "negative", description: "Too loud on voice" }
];

export const SCALES = CATEGORIES.filter(c => c.kind === "scale");
export const FLAGS = CATEGORIES.filter(c => c.kind === "flag");
export const POSITIVE_FLAGS = FLAGS.filter(c => c.tone === "positive");
export const NEGATIVE_FLAGS = FLAGS.filter(c => c.tone !== "positive");

/** The description of a score for a scale category, if it has one. */
export function levelLabel(category: RatingCategory, score: number): string | undefined {
    return category.levels?.[score - 1];
}
