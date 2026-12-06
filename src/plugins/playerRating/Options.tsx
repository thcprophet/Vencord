import { LOOKING_FOR_LABELS, LookingFor } from "./scoring";
import { settings } from "./settings";
import { cardStyle, descriptionStyle, fieldStyle, titleStyle } from "./styles";
import { roleColorVoiceUsersActive } from "./voice";

const MODE_DESCRIPTIONS: Record<LookingFor, string> = {
    games: "Aim, Game Sense, Comms and Nade line ups count more. Friendly counts less.",
    mixed: "Every rated category counts the same.",
    vibes: "Friendly counts the most and Comms a bit more. The skill categories count less."
};

function Switch({ label, checked, onChange }: { label: string; checked: boolean; onChange: (value: boolean) => void; }) {
    return (
        <label style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 12, cursor: "pointer", color: "var(--text-normal)" }}>
            <span>{label}</span>
            <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={event => { event.preventDefault(); onChange(!checked); }} style={{
                width: 40, height: 24, padding: 3, border: 0, borderRadius: 999,
                background: checked ? "var(--status-positive, #23a55a)" : "var(--background-modifier-accent, #4e5058)",
                cursor: "pointer", display: "flex", alignItems: "center", justifyContent: checked ? "flex-end" : "flex-start"
            }}>
                <span style={{ width: 18, height: 18, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 2px #0005" }} />
            </button>
        </label>
    );
}

/** The plugin's options, shown in Prophecy Dashboard. */
export function RatingOptions() {
    const { showInContextMenu, lookingFor, voiceListIndicator } = settings.use(["showInContextMenu", "lookingFor", "voiceListIndicator"]);
    const mode = lookingFor as LookingFor;

    return (
        <div style={cardStyle}>
            <div style={titleStyle}>Options</div>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, color: "var(--text-normal)" }}>
                <span style={{ fontWeight: 600 }}>What are you looking for?</span>
                <select style={fieldStyle} value={mode} onChange={event => { settings.store.lookingFor = event.currentTarget.value as any; }}>
                    {(Object.keys(LOOKING_FOR_LABELS) as LookingFor[]).map(m => <option key={m} value={m}>{LOOKING_FOR_LABELS[m]}</option>)}
                </select>
                <span style={descriptionStyle}>{MODE_DESCRIPTIONS[mode]}</span>
            </label>

            <label style={{ display: "flex", flexDirection: "column", gap: 6, color: "var(--text-normal)" }}>
                <span style={{ fontWeight: 600 }}>Voice channel list</span>
                <select style={fieldStyle} value={voiceListIndicator} onChange={event => { settings.store.voiceListIndicator = event.currentTarget.value as any; }}>
                    <option value="dot">Colored dot</option>
                    <option value="score">Score number</option>
                    <option value="name">Colored name</option>
                    <option value="both">Colored dot and name</option>
                    <option value="off">Off</option>
                </select>
                <span style={descriptionStyle}>Green is 7 or above and red is 4 or below. Anyone with a negative trait ticked is always red, whatever the score. Players you haven't rated show nothing.</span>
                {roleColorVoiceUsersActive() && <span style={descriptionStyle}>
                    Role Color Everywhere is coloring names in the voice list, so names keep their role color and the dot or score is added next to them. “Colored name” is shown as a dot.
                </span>}
            </label>

            <Switch label="Show “Rate player” when right-clicking a user" checked={showInContextMenu} onChange={value => { settings.store.showInContextMenu = value; }} />
        </div>
    );
}
