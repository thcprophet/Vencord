import { isPluginEnabled, plugins } from "@api/PluginManager";
import { Logger } from "@utils/Logger";

import { displayColor, LookingFor, weightedScore } from "./scoring";
import { settings } from "./settings";
import { getRating } from "./store";

const logger = new Logger("PlayerRating");

/** Inline style properties this plugin sets on a name. Anything else on the element is left alone. */
const OWN_PROPERTIES = ["color", "--vc-pr-symbol", "--vc-pr-color"];
const ID_PROPERTY = "--vc-pr-uid";

/**
 * Role Color Everywhere's "voice users" option patches the same spot as the voice list indicator,
 * and two patches there break each other. So PlayerRating steps aside while that option is on.
 */
export function roleColorVoiceUsersActive() {
    try {
        return isPluginEnabled("RoleColorEverywhere") && !!(plugins as any).RoleColorEverywhere?.settings?.store?.voiceUsers;
    } catch {
        return false;
    }
}

/** What the indicator should look like for a user, based on their rating and the current settings. */
function computeIndicator(userId: string): Record<string, string> {
    const mode = settings.store.voiceListIndicator;
    if (mode === "off") return {};

    const rating = getRating(userId);
    if (!rating) return {};

    const score = weightedScore(rating.scores, settings.store.lookingFor as LookingFor);
    const color = displayColor(score, rating.flags);
    if (!color) return {};

    const style: Record<string, string> = {};

    if (mode === "name" || mode === "both") style.color = color;
    if (mode === "dot" || mode === "both") {
        style["--vc-pr-symbol"] = '"●"';
        style["--vc-pr-color"] = color;
    } else if (mode === "score") {
        // A player with only negative traits has no score to show, so they get the dot instead
        style["--vc-pr-symbol"] = score === null ? '"●"' : `"${score.toFixed(1)}"`;
        style["--vc-pr-color"] = color;
    }
    return style;
}

/**
 * Style for the name in the voice channel list, used by the patch. The dot and number are drawn by
 * style.css from the custom properties set here. The user id is always included so the element can be
 * found again and updated when ratings change without waiting for Discord to redraw it.
 */
export function getVoiceStyle(userId: string): Record<string, string> | undefined {
    try {
        return { [ID_PROPERTY]: `"${userId}"`, ...computeIndicator(userId) };
    } catch (err) {
        logger.error("Failed to build voice list style:", err);
    }
}

function updateElement(element: HTMLElement) {
    const userId = element.style.getPropertyValue(ID_PROPERTY).match(/\d+/)?.[0];
    if (!userId) return;

    const wanted = computeIndicator(userId);
    for (const property of OWN_PROPERTIES) {
        const value = wanted[property];
        if (value === undefined) {
            if (element.style.getPropertyValue(property)) element.style.removeProperty(property);
        } else if (element.style.getPropertyValue(property) !== value) {
            element.style.setProperty(property, value);
        }
    }
}

let refreshQueued = false;

/** Re-applies indicators to the names currently on screen. Safe to call as often as you like. */
export function refreshVoiceList() {
    if (refreshQueued) return;
    refreshQueued = true;

    requestAnimationFrame(() => {
        refreshQueued = false;
        try {
            document.querySelectorAll<HTMLElement>(`[style*="${ID_PROPERTY}"]`).forEach(updateElement);
        } catch (err) {
            logger.error("Failed to refresh the voice list:", err);
        }
    });
}

/** Removes every indicator this plugin added to the names on screen. */
export function clearVoiceList() {
    document.querySelectorAll<HTMLElement>(`[style*="${ID_PROPERTY}"]`).forEach(element => {
        for (const property of OWN_PROPERTIES) element.style.removeProperty(property);
    });
}
