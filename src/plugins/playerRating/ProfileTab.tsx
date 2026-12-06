import { classes } from "@utils/misc";
import { findCssClassesLazy } from "@webpack";
import { ScrollerThin } from "@webpack/common";

import { RatingFields, ScoreSummary, useRatingForm } from "./RatingForm";
import { userToTarget } from "./RatingModal";
import { useRatings } from "./store";
import { buttonStyle, dangerButtonStyle, descriptionStyle } from "./styles";

const TabBarClasses = findCssClassesLazy("tabPanelScroller", "tabBarPanel");

function ProfileTabContent({ user }: { user: any; }) {
    useRatings(); // re-render when ratings change elsewhere (for example from the dashboard)
    const form = useRatingForm(userToTarget(user));

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
            <ScoreSummary scores={form.scores} flags={form.flags} />
            <RatingFields form={form} />
            <div style={{ display: "flex", alignItems: "center", gap: 8, position: "sticky", bottom: 0, paddingTop: 8 }}>
                <span style={{ ...descriptionStyle, marginRight: "auto" }}>{form.dirty ? "You have unsaved changes." : form.existing ? "Saved." : ""}</span>
                {form.existing && <button type="button" style={dangerButtonStyle} onClick={form.remove}>Remove</button>}
                <button type="button" style={{ ...buttonStyle, opacity: form.dirty && !form.saving ? 1 : 0.5 }} disabled={!form.dirty || form.saving} onClick={form.save}>Save</button>
            </div>
        </div>
    );
}

/** Content of the "Player Rating" tab in the user profile modal. */
export function ProfileTab({ user, onClose }: { user: any; onClose?: () => void; }) {
    return (
        <ScrollerThin className={classes(TabBarClasses.tabPanelScroller, "vc-playerrating-tab-scroller")} fade onClose={onClose}>
            {/* keyed by user so switching profiles never carries over unsaved edits */}
            <ProfileTabContent key={user.id} user={user} />
        </ScrollerThin>
    );
}
