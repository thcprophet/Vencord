import { isPluginEnabled, plugins } from "@api/PluginManager";
import { PlainSettings } from "@api/Settings";
import { Logger } from "@utils/Logger";
import { GuildStore } from "@webpack/common";

import { displayColor, LookingFor, weightedScore } from "./scoring";
import { settings } from "./settings";
import { getRating } from "./store";

const logger = new Logger("PlayerRating");

/** Inline style properties this plugin sets on a name. Anything else on the element is left alone. */
const OWN_PROPERTIES = ["color", "--vc-pr-symbol", "--vc-pr-color"];

/** The name color belongs to Role Color Everywhere while sharing with it, so it's never touched then. */
const ownedProperties = () => sharingWithRoleColors ? OWN_PROPERTIES.filter(p => p !== "color") : OWN_PROPERTIES;
const ID_PROPERTY = "--vc-pr-uid";

/**
 * Whether Role Color Everywhere is coloring names in the voice list. Its "voice users" option defaults to
 * on, and an option that was never changed isn't in the saved settings at all, so a missing value means on.
 *
 * This runs while patches are being registered, and plugins are set up one at a time in that loop, so
 * Role Color Everywhere's own `settings.store` / `settings.plain` aren't usable yet (they throw). The saved
 * settings are read directly instead.
 */
export function roleColorVoiceUsersActive() {
    const rce = (plugins as any).RoleColorEverywhere;
    if (!rce || !isPluginEnabled("RoleColorEverywhere")) return false;

    const saved = (PlainSettings.plugins as any).RoleColorEverywhere?.voiceUsers;
    return (saved ?? rce.settings?.def?.voiceUsers?.default ?? true) !== false;
}

/** True while this plugin adds its indicator on top of Role Color Everywhere's own voice list styling. */
let sharingWithRoleColors = false;
let stopSharing: (() => void) | undefined;

/**
 * Two plugins can't both patch the voice list name, so when Role Color Everywhere owns that spot this plugin
 * stays out of the patch and instead adds its indicator to the style Role Color Everywhere already returns.
 * Role colors are untouched: names keep their role color and the dot or score goes next to them.
 */
export function startSharingWithRoleColors() {
    stopSharingWithRoleColors();
    if (!roleColorVoiceUsersActive()) return;

    const rce = (plugins as any).RoleColorEverywhere;
    const original = rce?.getColorStyle;
    if (typeof original !== "function") {
        logger.warn("Role Color Everywhere has no getColorStyle, so the voice list indicator can't be shown next to its colors.");
        return;
    }

    const wrapped = function (this: any, userId: string, channelOrGuildId: string) {
        const base = original.call(this, userId, channelOrGuildId);
        try {
            // The same function also styles reactions and poll results, where the second argument is a
            // channel. In the voice list it's a server, so that's how the voice list is told apart.
            if (userId && channelOrGuildId && GuildStore.getGuild(channelOrGuildId)) {
                return { ...base, ...getVoiceStyle(userId) };
            }
        } catch (err) {
            logger.error("Failed to add the voice list indicator to Role Color Everywhere's style:", err);
        }
        return base;
    };

    rce.getColorStyle = wrapped;
    sharingWithRoleColors = true;
    stopSharing = () => {
        if (rce.getColorStyle === wrapped) rce.getColorStyle = original;
        sharingWithRoleColors = false;
        stopSharing = undefined;
    };
}

export function stopSharingWithRoleColors() {
    stopSharing?.();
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

    const wantsName = mode === "name" || mode === "both";
    // Role Color Everywhere owns the name color, so a "colored name" request is shown as a dot instead
    const showDot = mode === "dot" || mode === "both" || (sharingWithRoleColors && wantsName);

    if (wantsName && !sharingWithRoleColors) style.color = color;
    if (showDot) {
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
    for (const property of ownedProperties()) {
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
        for (const property of ownedProperties()) element.style.removeProperty(property);
    });
}
