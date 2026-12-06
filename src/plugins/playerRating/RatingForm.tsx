import { showToast, useState } from "@webpack/common";

import { levelLabel, NEGATIVE_FLAGS, POSITIVE_FLAGS, RatingCategory, SCALES } from "./categories";
import { displayColor, LOOKING_FOR_LABELS, LookingFor, negativeTraits, weightedScore } from "./scoring";
import { settings } from "./settings";
import { deleteRating, getRating, RatingTarget, saveRating } from "./store";
import { cardStyle, DANGER, descriptionStyle, fieldStyle, POSITIVE, scoreColor, titleStyle } from "./styles";

export function ScaleRow({ category, value, onChange, onClear }: {
    category: RatingCategory;
    value: number | undefined;
    onChange: (value: number) => void;
    onClear: () => void;
}) {
    const rated = value !== undefined;
    const level = rated ? levelLabel(category, value) : undefined;
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontWeight: 600, color: "var(--header-primary)" }}>{category.label}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 700, color: rated ? scoreColor(value) : "var(--text-muted)" }}>
                        {rated ? `${value}/10${level ? ` · ${level}` : ""}` : "Not rated"}
                    </span>
                    {rated && <button
                        type="button"
                        aria-label={`Clear ${category.label}`}
                        onClick={onClear}
                        style={{ border: 0, background: "transparent", color: "var(--text-muted)", cursor: "pointer", fontSize: 16, padding: 0 }}
                    >×</button>}
                </span>
            </div>
            <input
                type="range"
                min={1}
                max={10}
                step={1}
                value={value ?? 5}
                aria-label={category.label}
                // An unrated slider rests at 5, so a click on the thumb would not change anything on its own.
                onPointerDown={() => { if (!rated) onChange(5); }}
                onChange={event => onChange(Number(event.currentTarget.value))}
                style={{ width: "100%", accentColor: "var(--brand-500)", opacity: rated ? 1 : 0.45, cursor: "pointer" }}
            />
            {category.levels
                ? <div style={{ ...descriptionStyle, display: "flex", justifyContent: "space-between", gap: 8 }}>
                    <span>1 · {category.levels[0]}</span>
                    <span>5 · {category.levels[4]}</span>
                    <span>10 · {category.levels[9]}</span>
                </div>
                : <div style={descriptionStyle}>{category.description}</div>}
        </div>
    );
}

export function CheckRow({ category, checked, onChange }: {
    category: RatingCategory;
    checked: boolean;
    onChange: (value: boolean) => void;
}) {
    const color = category.tone === "positive" ? POSITIVE : DANGER;
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={() => onChange(!checked)}
            style={{
                display: "flex", alignItems: "center", gap: 10, width: "100%", textAlign: "left",
                padding: "6px 0", border: 0, background: "transparent", cursor: "pointer", font: "inherit",
                color: "var(--text-normal)"
            }}
        >
            <span style={{
                flex: "0 0 auto", width: 22, height: 22, boxSizing: "border-box", borderRadius: 4,
                border: `2px solid ${checked ? color : "var(--interactive-normal, var(--text-muted))"}`,
                background: checked ? color : "transparent", color: "#fff",
                display: "flex", alignItems: "center", justifyContent: "center", fontSize: 15, fontWeight: 700
            }}>{checked ? "✓" : ""}</span>
            <span style={{ display: "flex", flexDirection: "column" }}>
                <span style={{ fontWeight: 600, color: "var(--header-primary)" }}>{category.label}</span>
                <span style={descriptionStyle}>{category.description}</span>
            </span>
        </button>
    );
}

function SectionTitle({ children }: { children: string; }) {
    return <div style={{ fontSize: 12, fontWeight: 700, textTransform: "uppercase", color: "var(--header-secondary, var(--text-muted))" }}>{children}</div>;
}

/** State and actions for editing one player's rating. Shared by the rating modal and the profile tab. */
export function useRatingForm(target: RatingTarget) {
    const existing = getRating(target.id);
    const [scores, setScores] = useState<Record<string, number>>({ ...existing?.scores });
    const [flags, setFlags] = useState<Record<string, boolean>>({ ...existing?.flags });
    const [note, setNote] = useState(existing?.note ?? "");
    const [saving, setSaving] = useState(false);

    const sameFlags = (a: Record<string, boolean>, b: Record<string, boolean>) => {
        const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
        return [...keys].every(k => !!a[k] === !!b[k]);
    };
    const sameScores = (a: Record<string, number>, b: Record<string, number>) => {
        const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
        return [...keys].every(k => a[k] === b[k]);
    };
    const dirty = !sameScores(scores, existing?.scores ?? {})
        || !sameFlags(flags, existing?.flags ?? {})
        || note.trim() !== (existing?.note ?? "");

    return {
        target, existing, scores, flags, note, saving, dirty,
        setNote,
        setScore: (key: string, value: number) => setScores(s => ({ ...s, [key]: value })),
        clearScore: (key: string) => setScores(s => {
            const next = { ...s };
            delete next[key];
            return next;
        }),
        setFlag: (key: string, value: boolean) => setFlags(f => ({ ...f, [key]: value })),

        /** Returns true if the rating was written. */
        async save() {
            setSaving(true);
            try {
                const result = await saveRating(target, { scores, flags, note });
                showToast({
                    text: result === "saved" ? `Rating saved for ${target.name}` : "Nothing was rated, so no rating was kept",
                    variant: "success"
                });
                return true;
            } catch (err) {
                console.error("[PlayerRating] Failed to save rating:", err);
                showToast({ text: "Couldn't save the rating", variant: "critical" });
                return false;
            } finally {
                setSaving(false);
            }
        },

        async remove() {
            await deleteRating(target.id);
            setScores({});
            setFlags({});
            setNote("");
            showToast({ text: `Rating removed for ${target.name}`, variant: "success" });
        }
    };
}

export type RatingForm = ReturnType<typeof useRatingForm>;

export function RatingFields({ form }: { form: RatingForm; }) {
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <SectionTitle>Ratings (1 to 10)</SectionTitle>
            {SCALES.map(category => (
                <ScaleRow
                    key={category.key}
                    category={category}
                    value={form.scores[category.key]}
                    onChange={value => form.setScore(category.key, value)}
                    onClear={() => form.clearScore(category.key)}
                />
            ))}

            <SectionTitle>Positive traits</SectionTitle>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {POSITIVE_FLAGS.map(category => (
                    <CheckRow key={category.key} category={category} checked={!!form.flags[category.key]} onChange={value => form.setFlag(category.key, value)} />
                ))}
            </div>

            <SectionTitle>Negative traits</SectionTitle>
            <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                {NEGATIVE_FLAGS.map(category => (
                    <CheckRow key={category.key} category={category} checked={!!form.flags[category.key]} onChange={value => form.setFlag(category.key, value)} />
                ))}
            </div>

            <SectionTitle>Note</SectionTitle>
            <textarea
                style={{ ...fieldStyle, minHeight: 72, resize: "vertical" }}
                value={form.note}
                maxLength={500}
                placeholder="Anything worth remembering (optional)"
                onChange={event => form.setNote(event.currentTarget.value)}
            />
        </div>
    );
}

/** Overall score for the current "What are you looking for?" mode, plus how it looks in the other modes. */
export function ScoreSummary({ scores, flags }: { scores: Record<string, number>; flags: Record<string, boolean>; }) {
    const { lookingFor } = settings.use(["lookingFor"]);
    const current = lookingFor as LookingFor;
    const overall = weightedScore(scores, current);
    const negatives = negativeTraits(flags);
    const modes = Object.keys(LOOKING_FOR_LABELS) as LookingFor[];

    return (
        <div style={{ ...cardStyle, flexDirection: "row", alignItems: "center", gap: 16 }}>
            <div style={{ flex: "0 0 auto", textAlign: "center", minWidth: 72 }}>
                <div style={{ fontSize: 32, fontWeight: 800, lineHeight: "36px", color: displayColor(overall, flags) ?? "var(--text-muted)" }}>
                    {overall === null ? "–" : overall.toFixed(1)}
                </div>
                <div style={descriptionStyle}>Overall</div>
            </div>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 4 }}>
                <div style={titleStyle}>For: {LOOKING_FOR_LABELS[current]}</div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
                    {modes.filter(m => m !== current).map(mode => {
                        const value = weightedScore(scores, mode);
                        return <span key={mode} style={descriptionStyle}>
                            {LOOKING_FOR_LABELS[mode]}: <b style={{ color: displayColor(value, flags) }}>{value === null ? "–" : value.toFixed(1)}</b>
                        </span>;
                    })}
                </div>
                {negatives.length > 0 && <div style={{ ...descriptionStyle, color: DANGER }}>
                    Shown in red because of: {negatives.map(c => c.label).join(", ")}
                </div>}
                {overall === null && !negatives.length && <div style={descriptionStyle}>Rate at least one category to get a score.</div>}
            </div>
        </div>
    );
}
