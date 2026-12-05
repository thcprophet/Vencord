import { addGlobalContextMenuPatch, removeGlobalContextMenuPatch } from "@api/ContextMenu";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { Menu, UserStore } from "@webpack/common";

import { openRatingModal, userToTarget } from "./RatingModal";
import { RatingsPanel } from "./RatingsPanel";
import { ensureLoaded, getRating } from "./store";

export const settings = definePluginSettings({
    showInContextMenu: {
        type: OptionType.BOOLEAN,
        description: "Show “Rate player” when right-clicking a user",
        default: true
    },
    ratingsManager: {
        type: OptionType.COMPONENT,
        component: RatingsPanel
    }
});

// Re-exported so Prophecy Dashboard can embed the same panel.
export { RatingsPanel };

const contextMenuPatch = (navId: string, children: any[], ...args: any[]) => {
    if (!settings.store.showInContextMenu) return;

    const user = args[0]?.user;
    if (!user?.id || user.id === UserStore.getCurrentUser()?.id || !Array.isArray(children)) return;
    if (children.some((c: any) => c?.props?.id === "vc-playerrating-group")) return;

    children.push(
        <Menu.MenuSeparator />,
        <Menu.MenuGroup id="vc-playerrating-group">
            <Menu.MenuItem
                id="vc-playerrating-rate"
                label={getRating(user.id) ? "Edit player rating" : "Rate player"}
                action={() => openRatingModal(userToTarget(user))}
            />
        </Menu.MenuGroup>
    );
};

export default definePlugin({
    name: "PlayerRating",
    description: "Rate other players' skill and behaviour with 1-10 scores and check marks",
    authors: [{ name: "thcProphet", id: 828010614349365288n }],
    settings,
    start() {
        ensureLoaded();
        addGlobalContextMenuPatch(contextMenuPatch);
    },
    stop() {
        removeGlobalContextMenuPatch(contextMenuPatch);
    }
});
