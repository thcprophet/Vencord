import { addGlobalContextMenuPatch, removeGlobalContextMenuPatch } from "@api/ContextMenu";
import ErrorBoundary from "@components/ErrorBoundary";
import { Logger } from "@utils/Logger";
import definePlugin from "@utils/types";
import { Menu, UserStore } from "@webpack/common";

import { RatingOptions } from "./Options";
import { ProfileTab } from "./ProfileTab";
import { openRatingModal, userToTarget } from "./RatingModal";
import { RatingsPanel } from "./RatingsPanel";
import { settings } from "./settings";
import { ensureLoaded, getRating, subscribe } from "./store";
import managedStyle from "./style.css?managed";
import { clearVoiceList, getVoiceStyle, refreshVoiceList, roleColorVoiceUsersActive, startSharingWithRoleColors, stopSharingWithRoleColors } from "./voice";

// Re-exported so Prophecy Dashboard can embed the same panels.
export { RatingOptions, RatingsPanel, settings };

const logger = new Logger("PlayerRating");

let stopWatchingRatings: (() => void) | undefined;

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

const TAB_SECTION = "PLAYER_RATING";

/*
 * The profile tab uses the same hook points as MutualGroupDMs, and the matches below are written
 * so both plugins can be enabled together:
 *  - getProps also accepts the already-patched `MutualGroupDMs.getProps(...)` expression
 *  - the render patch looks past MutualGroupDMs' ternary
 *  - the tab bar class patch looks past MutualGroupDMs' extra class
 */
const MUTUAL_GROUPS_GET_PROPS = String.raw`Vencord\.Plugins\.plugins\["MutualGroupDMs"\]\.getProps\(\i\)`;
const MUTUAL_GROUPS_RENDER = String.raw`\i\.section==='MUTUAL_GDMS'\?Vencord\.Plugins\.plugins\["MutualGroupDMs"\]\.renderMutualGDMs\(arguments\[0\]\):`;

export default definePlugin({
    name: "PlayerRating",
    description: "Rate other players' skill and behaviour, see scores in the voice list and on profiles",
    authors: [{ name: "thcProphet", id: 828010614349365288n }],
    settings,
    managedStyle,

    patches: [
        // Voice channel list: same match as RoleColorEverywhere's "voice users", so it keeps working with Discord updates
        {
            find: "#{intl::GUEST_NAME_SUFFIX})]",
            replacement: {
                match: /#{intl::GUEST_NAME_SUFFIX}.{0,50}?""\](?<=guildId:(\i),.+?user:(\i).+?)/,
                replace: "$&,style:$self.getVoiceStyle($2.id),"
            },
            // Two patches on this spot break each other, so when RoleColorEverywhere owns it the indicator
            // is added to its style at runtime instead (see startSharingWithRoleColors)
            predicate: () => !roleColorVoiceUsersActive()
        },
        // Legacy user profile modal
        {
            find: ".BOT_DATA_ACCESS?(",
            replacement: [
                {
                    match: new RegExp(String.raw`(?<=initialSection:\i=\i\.\i\.USER_INFO,onClose:\i\}=)(${MUTUAL_GROUPS_GET_PROPS}|\i)`),
                    replace: "$self.getProps($1)"
                },
                {
                    match: /\(0,\i\.jsx\)\(\i,\{items:\i,section:(\i)/,
                    replace: `$1==='${TAB_SECTION}'?$self.renderRatingTab({...arguments[0],isLegacy:true}):$&`
                },
                {
                    match: /className:\i\.\i(?=(?: \+ "[^"]*")?,type:"top")/,
                    replace: '$& + " vc-playerrating-modal-tab-bar"'
                }
            ]
        },
        // User profile modal v2
        {
            find: ".WIDGETS?",
            replacement: [
                {
                    match: new RegExp(String.raw`(?<=items:\i,initialSection:\i,onClose:\i\}=)(${MUTUAL_GROUPS_GET_PROPS}|\i)`),
                    replace: "$self.getProps($1)"
                },
                {
                    match: new RegExp(String.raw`children:(?=(?:${MUTUAL_GROUPS_RENDER})?.{0,100}?component:.+?section:(\i))`),
                    replace: `$&$1.section==='${TAB_SECTION}'?$self.renderRatingTab(arguments[0]):`
                },
                {
                    match: /type:"top",/,
                    replace: '$&className:"vc-playerrating-modal-v2-tab-bar",'
                }
            ]
        }
    ],

    getVoiceStyle,

    getProps(props: { user: any; items: any[]; }) {
        try {
            const { user } = props;
            if (!user || user.bot || user.id === UserStore.getCurrentUser()?.id) return props;
            if (props.items.some(item => item?.section === TAB_SECTION)) return props;

            return { ...props, items: [...props.items, { text: "Player Rating", section: TAB_SECTION }] };
        } catch (err) {
            logger.error("Failed to add the Player Rating tab:", err);
        }

        return props;
    },

    renderRatingTab: ErrorBoundary.wrap(({ user, onClose }: { user: any; onClose?: () => void; }) => (
        <ProfileTab user={user} onClose={onClose} />
    )),

    start() {
        // Rows already on screen only pick up ratings when Discord redraws them, so update them directly
        ensureLoaded().then(refreshVoiceList);
        stopWatchingRatings = subscribe(refreshVoiceList);
        startSharingWithRoleColors();
        addGlobalContextMenuPatch(contextMenuPatch);
    },
    stop() {
        stopWatchingRatings?.();
        stopWatchingRatings = undefined;
        stopSharingWithRoleColors();
        clearVoiceList();
        removeGlobalContextMenuPatch(contextMenuPatch);
    }
});
