import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { RatingsPanel } from "./RatingsPanel";
import { refreshVoiceList } from "./voice";

export const settings = definePluginSettings({
    showInContextMenu: {
        type: OptionType.BOOLEAN,
        description: "Show “Rate player” when right-clicking a user",
        default: true
    },
    lookingFor: {
        type: OptionType.SELECT,
        onChange: () => refreshVoiceList(),
        description: "What are you looking for? Changes how much each category counts towards a player's overall score",
        options: [
            { label: "Good games", value: "games" },
            { label: "Mixed", value: "mixed", default: true },
            { label: "Good vibes", value: "vibes" }
        ]
    },
    voiceListIndicator: {
        type: OptionType.SELECT,
        onChange: () => refreshVoiceList(),
        description: "How to show a player's overall score in the voice channel list",
        options: [
            { label: "Colored dot", value: "dot", default: true },
            { label: "Score number", value: "score" },
            { label: "Colored name", value: "name" },
            { label: "Colored dot and name", value: "both" },
            { label: "Off", value: "off" }
        ]
    },
    // The ratings themselves. They live in the settings file (not a separate database) so Vencord's
    // settings backup and Vencord Cloud include them. Not shown in the UI.
    ratingsData: {
        type: OptionType.CUSTOM,
        default: {} as Record<string, unknown>
    },
    ratingsMigrated: {
        type: OptionType.BOOLEAN,
        description: "Whether ratings from the old database have been moved into the settings",
        default: false,
        hidden: true
    },
    ratingsManager: {
        type: OptionType.COMPONENT,
        // Wrapped so the settings and the panel can import each other without a load-order problem.
        component: () => <RatingsPanel />
    }
});
