import { copyWithToast } from "@utils/discord";
import { showToast, UserStore, useState } from "@webpack/common";

import { FLAGS, levelLabel, SCALES } from "./categories";
import { openRatingModal } from "./RatingModal";
import { displayColor, LOOKING_FOR_LABELS, LookingFor, weightedScore } from "./scoring";
import { settings } from "./settings";
import { deleteRating, exportRatings, importRatings, PlayerRating, useRatings } from "./store";
import { buttonStyle, cardStyle, DANGER, dangerButtonStyle, descriptionStyle, fieldStyle, POSITIVE, secondaryButtonStyle, titleStyle } from "./styles";

type SortKey = "recent" | "name" | "high" | "low";

function resolveDisplay(rating: PlayerRating) {
    const live: any = UserStore.getUser(rating.userId);
    return {
        name: live?.globalName ?? live?.username ?? rating.name,
        avatarUrl: (live?.getAvatarURL?.(undefined, 64, false) ?? rating.avatarUrl) as string | null
    };
}

function Chip({ text, color, title }: { text: string; color?: string; title?: string; }) {
    return <span title={title} style={{
        fontSize: 12, padding: "2px 8px", borderRadius: 999, whiteSpace: "nowrap",
        background: "var(--background-modifier-accent, #4e5058)", color: color ?? "var(--text-normal)"
    }}>{text}</span>;
}

function RatingRow({ rating, mode }: { rating: PlayerRating; mode: LookingFor; }) {
    const [confirming, setConfirming] = useState(false);
    const { name, avatarUrl } = resolveDisplay(rating);
    const overall = weightedScore(rating.scores, mode);
    const rated = SCALES.filter(c => rating.scores[c.key] !== undefined);
    const flagged = FLAGS.filter(c => rating.flags[c.key]);

    return (
        <div style={{ ...cardStyle, flexDirection: "row", alignItems: "center", gap: 12 }}>
            {avatarUrl
                ? <img src={avatarUrl} alt="" width={40} height={40} style={{ borderRadius: "50%", flex: "0 0 auto" }} />
                : <div style={{ width: 40, height: 40, borderRadius: "50%", background: "var(--background-modifier-accent, #4e5058)", flex: "0 0 auto" }} />}

            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, minWidth: 0 }}>
                    <span style={{ fontWeight: 600, color: "var(--header-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{name}</span>
                    {overall !== null && <span style={{ fontWeight: 700, color: displayColor(overall, rating.flags) }}>{overall.toFixed(1)}</span>}
                </div>

                {(rated.length > 0 || flagged.length > 0) && <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
                    {rated.map(c => <Chip key={c.key} text={`${c.label} ${rating.scores[c.key]}`} title={levelLabel(c, rating.scores[c.key])} />)}
                    {flagged.map(c => <Chip key={c.key} text={c.label} color={c.tone === "positive" ? POSITIVE : DANGER} />)}
                </div>}

                {rating.note && <div style={{ ...descriptionStyle, overflowWrap: "anywhere" }}>{rating.note}</div>}
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 6, flex: "0 0 auto" }}>
                <button type="button" style={{ ...buttonStyle, padding: "6px 10px" }} onClick={() => openRatingModal({ id: rating.userId, name, avatarUrl })}>Edit</button>
                {confirming
                    ? <button type="button" style={{ ...dangerButtonStyle, padding: "6px 10px" }} onClick={() => deleteRating(rating.userId)} onBlur={() => setConfirming(false)} autoFocus>Confirm</button>
                    : <button type="button" style={{ ...secondaryButtonStyle, padding: "6px 10px" }} onClick={() => setConfirming(true)}>Delete</button>}
            </div>
        </div>
    );
}

function DataTools() {
    const [importing, setImporting] = useState(false);
    const [text, setText] = useState("");

    async function onImport() {
        try {
            const count = await importRatings(text);
            showToast({ text: count ? `Imported ${count} rating(s)` : "Nothing new to import", variant: "success" });
            if (count) {
                setText("");
                setImporting(false);
            }
        } catch (err) {
            showToast({ text: err instanceof Error ? err.message : "Import failed", variant: "critical" });
        }
    }

    return (
        <div style={cardStyle}>
            <div style={titleStyle}>Backup</div>
            <div style={descriptionStyle}>
                Ratings are stored in this browser/client only. Copy an export to back them up or move them to another install.
            </div>
            <div style={{ display: "flex", gap: 8 }}>
                <button type="button" style={buttonStyle} onClick={() => copyWithToast(exportRatings(), "Ratings copied to clipboard!")}>Copy export</button>
                <button type="button" style={secondaryButtonStyle} onClick={() => setImporting(v => !v)}>{importing ? "Cancel import" : "Import"}</button>
            </div>
            {importing && <>
                <textarea
                    style={{ ...fieldStyle, minHeight: 100, resize: "vertical", fontFamily: "monospace" }}
                    value={text}
                    placeholder="Paste exported ratings here"
                    onChange={event => setText(event.currentTarget.value)}
                />
                <div><button type="button" style={buttonStyle} onClick={onImport} disabled={!text.trim()}>Merge into my ratings</button></div>
            </>}
        </div>
    );
}

/** Used both in the plugin's own settings page and as a tab in Prophecy Dashboard. */
export function RatingsPanel() {
    const ratings = useRatings();
    const mode = settings.use(["lookingFor"]).lookingFor as LookingFor;
    const [query, setQuery] = useState("");
    const [sort, setSort] = useState<SortKey>("recent");

    const needle = query.trim().toLowerCase();
    const visible = ratings
        .filter(r => !needle || r.userId.includes(needle) || resolveDisplay(r).name.toLowerCase().includes(needle))
        .sort((a, b) => {
            if (sort === "name") return resolveDisplay(a).name.localeCompare(resolveDisplay(b).name);
            if (sort === "recent") return b.updatedAt - a.updatedAt;
            const sa = weightedScore(a.scores, mode);
            const sb = weightedScore(b.scores, mode);
            // Players with no 1-10 rating always go last.
            if (sa === null || sb === null) return sa === sb ? 0 : sa === null ? 1 : -1;
            return sort === "high" ? sb - sa : sa - sb;
        });

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 14 }}>
            <div style={cardStyle}>
                <div style={titleStyle}>Rated players ({ratings.length})</div>
                <div style={descriptionStyle}>
                    Right-click any user and choose “Rate player”, or use the Player Rating tab on their profile. Scores are weighted for: {LOOKING_FOR_LABELS[mode]}.
                </div>
                <div style={{ display: "flex", gap: 8 }}>
                    <input
                        style={{ ...fieldStyle, flex: 1 }}
                        value={query}
                        placeholder="Search by name or user ID"
                        onChange={event => setQuery(event.currentTarget.value)}
                    />
                    <select style={{ ...fieldStyle, width: "auto" }} value={sort} onChange={event => setSort(event.currentTarget.value as SortKey)}>
                        <option value="recent">Recently updated</option>
                        <option value="name">Name</option>
                        <option value="high">Highest rated</option>
                        <option value="low">Lowest rated</option>
                    </select>
                </div>
            </div>

            {visible.map(rating => <RatingRow key={rating.userId} rating={rating} mode={mode} />)}

            {!visible.length && <div style={descriptionStyle}>
                {ratings.length ? "No players match your search." : "No players rated yet."}
            </div>}

            <DataTools />
        </div>
    );
}
