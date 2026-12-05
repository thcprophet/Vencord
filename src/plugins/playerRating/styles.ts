import type { CSSProperties } from "react";

export const buttonStyle: CSSProperties = {
    padding: "8px 12px", border: 0, borderRadius: 5, background: "var(--brand-500)",
    color: "white", cursor: "pointer", fontWeight: 600
};
export const secondaryButtonStyle: CSSProperties = {
    ...buttonStyle, background: "var(--background-modifier-accent, #4e5058)"
};
export const dangerButtonStyle: CSSProperties = {
    ...buttonStyle, background: "var(--button-danger-background, #da373c)"
};
export const cardStyle: CSSProperties = {
    border: "1px solid var(--border-subtle)", borderRadius: 8, padding: 14,
    display: "flex", flexDirection: "column", gap: 10
};
export const titleStyle: CSSProperties = { fontSize: 16, fontWeight: 700, color: "var(--header-primary)" };
export const descriptionStyle: CSSProperties = { fontSize: 13, color: "var(--text-muted)", lineHeight: 1.4 };
export const fieldStyle: CSSProperties = {
    width: "100%", boxSizing: "border-box", padding: "9px 10px", borderRadius: 5,
    border: "1px solid var(--input-border, var(--border-subtle))",
    background: "var(--input-background, var(--background-secondary))", color: "var(--text-normal)", font: "inherit"
};

export const POSITIVE = "var(--status-positive, #23a55a)";
export const WARNING = "var(--status-warning, #f0b232)";
export const DANGER = "var(--status-danger, #f23f43)";

export function scoreColor(score: number) {
    return score >= 7 ? POSITIVE : score <= 4 ? DANGER : WARNING;
}
