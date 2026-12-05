import { ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalRoot, ModalSize, openModal } from "@utils/modal";
import { showToast, useState } from "@webpack/common";

import { levelLabel, NEGATIVE_FLAGS, POSITIVE_FLAGS, RatingCategory, SCALES } from "./categories";
import { deleteRating, ensureLoaded, getRating, RatingTarget, saveRating } from "./store";
import { buttonStyle, DANGER, dangerButtonStyle, descriptionStyle, fieldStyle, POSITIVE, scoreColor, secondaryButtonStyle } from "./styles";

const Root = ModalRoot as any;
const Header = ModalHeader as any;
const Content = ModalContent as any;
const Footer = ModalFooter as any;
const CloseButton = ModalCloseButton as any;

/** Turns a Discord user object into what the plugin stores. */
export function userToTarget(user: any): RatingTarget {
    return {
        id: user.id,
        name: user.globalName ?? user.username ?? user.id,
        avatarUrl: user.getAvatarURL?.(undefined, 64, false) ?? null
    };
}

export async function openRatingModal(target: RatingTarget) {
    await ensureLoaded();
    openModal(props => <RatingModal modalProps={props} target={target} />);
}

function ScaleRow({ category, value, onChange, onClear }: {
    category: RatingCategory;
    value: number | undefined;
    onChange: (value: number) => void;
    onClear: () => void;
}) {
    const rated = value !== undefined;
    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 8 }}>
                <span style={{ fontWeight: 600, color: "var(--header-primary)" }}>{category.label}</span>
                <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
                    <span style={{ fontWeight: 700, color: rated ? scoreColor(value) : "var(--text-muted)" }}>
                        {rated ? `${value}/10${levelLabel(category, value) ? ` · ${levelLabel(category, value)}` : ""}` : "Not rated"}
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

function CheckRow({ category, checked, onChange }: {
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

function RatingModal({ modalProps, target }: { modalProps: any; target: RatingTarget; }) {
    const existing = getRating(target.id);
    const [scores, setScores] = useState<Record<string, number>>({ ...existing?.scores });
    const [flags, setFlags] = useState<Record<string, boolean>>({ ...existing?.flags });
    const [note, setNote] = useState(existing?.note ?? "");
    const [saving, setSaving] = useState(false);

    const setScore = (key: string, value: number) => setScores(s => ({ ...s, [key]: value }));
    const clearScore = (key: string) => setScores(s => {
        const next = { ...s };
        delete next[key];
        return next;
    });

    async function onSave() {
        setSaving(true);
        try {
            const result = await saveRating(target, { scores, flags, note });
            showToast({ text: result === "saved" ? `Rating saved for ${target.name}` : "Nothing was rated, so no rating was kept", variant: "success" });
            modalProps.onClose();
        } catch (err) {
            console.error("[PlayerRating] Failed to save rating:", err);
            showToast({ text: "Couldn't save the rating", variant: "critical" });
            setSaving(false);
        }
    }

    async function onRemove() {
        await deleteRating(target.id);
        showToast({ text: `Rating removed for ${target.name}`, variant: "success" });
        modalProps.onClose();
    }

    return (
        <Root {...modalProps} size={ModalSize.MEDIUM}>
            <Header separator={false}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                    {target.avatarUrl && <img src={target.avatarUrl} alt="" width={40} height={40} style={{ borderRadius: "50%" }} />}
                    <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 18, fontWeight: 700, color: "var(--header-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {existing ? "Edit rating" : "Rate player"}
                        </div>
                        <div style={{ ...descriptionStyle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{target.name}</div>
                    </div>
                </div>
                <CloseButton onClick={modalProps.onClose} />
            </Header>

            <Content>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 8 }}>
                    <SectionTitle>Ratings (1 to 10)</SectionTitle>
                    {SCALES.map(category => (
                        <ScaleRow
                            key={category.key}
                            category={category}
                            value={scores[category.key]}
                            onChange={value => setScore(category.key, value)}
                            onClear={() => clearScore(category.key)}
                        />
                    ))}

                    <SectionTitle>Positive traits</SectionTitle>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {POSITIVE_FLAGS.map(category => (
                            <CheckRow
                                key={category.key}
                                category={category}
                                checked={!!flags[category.key]}
                                onChange={value => setFlags(f => ({ ...f, [category.key]: value }))}
                            />
                        ))}
                    </div>

                    <SectionTitle>Negative traits</SectionTitle>
                    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
                        {NEGATIVE_FLAGS.map(category => (
                            <CheckRow
                                key={category.key}
                                category={category}
                                checked={!!flags[category.key]}
                                onChange={value => setFlags(f => ({ ...f, [category.key]: value }))}
                            />
                        ))}
                    </div>

                    <SectionTitle>Note</SectionTitle>
                    <textarea
                        style={{ ...fieldStyle, minHeight: 72, resize: "vertical" }}
                        value={note}
                        maxLength={500}
                        placeholder="Anything worth remembering (optional)"
                        onChange={event => setNote(event.currentTarget.value)}
                    />
                </div>
            </Content>

            <Footer>
                <div style={{ display: "flex", gap: 8, width: "100%", justifyContent: "flex-end" }}>
                    {existing && <button type="button" style={{ ...dangerButtonStyle, marginRight: "auto" }} onClick={onRemove}>Remove rating</button>}
                    <button type="button" style={secondaryButtonStyle} onClick={modalProps.onClose}>Cancel</button>
                    <button type="button" style={{ ...buttonStyle, opacity: saving ? 0.6 : 1 }} disabled={saving} onClick={onSave}>Save</button>
                </div>
            </Footer>
        </Root>
    );
}
