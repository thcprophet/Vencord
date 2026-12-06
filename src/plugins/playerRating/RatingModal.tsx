import { ModalCloseButton, ModalContent, ModalFooter, ModalHeader, ModalRoot, ModalSize, openModal } from "@utils/modal";

import { RatingFields, ScoreSummary, useRatingForm } from "./RatingForm";
import { ensureLoaded, RatingTarget } from "./store";
import { buttonStyle, dangerButtonStyle, descriptionStyle, secondaryButtonStyle } from "./styles";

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

function RatingModal({ modalProps, target }: { modalProps: any; target: RatingTarget; }) {
    const form = useRatingForm(target);

    return (
        <Root {...modalProps} size={ModalSize.MEDIUM}>
            <Header separator={false}>
                <div style={{ display: "flex", alignItems: "center", gap: 12, flex: 1, minWidth: 0 }}>
                    {target.avatarUrl && <img src={target.avatarUrl} alt="" width={40} height={40} style={{ borderRadius: "50%" }} />}
                    <div style={{ minWidth: 0 }}>
                        <div style={{ fontSize: 18, fontWeight: 700, color: "var(--header-primary)", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                            {form.existing ? "Edit rating" : "Rate player"}
                        </div>
                        <div style={{ ...descriptionStyle, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{target.name}</div>
                    </div>
                </div>
                <CloseButton onClick={modalProps.onClose} />
            </Header>

            <Content>
                <div style={{ display: "flex", flexDirection: "column", gap: 16, paddingBottom: 8 }}>
                    <ScoreSummary scores={form.scores} flags={form.flags} />
                    <RatingFields form={form} />
                </div>
            </Content>

            <Footer>
                <div style={{ display: "flex", gap: 8, width: "100%", justifyContent: "flex-end" }}>
                    {form.existing && <button type="button" style={{ ...dangerButtonStyle, marginRight: "auto" }} onClick={async () => { await form.remove(); modalProps.onClose(); }}>Remove rating</button>}
                    <button type="button" style={secondaryButtonStyle} onClick={modalProps.onClose}>Cancel</button>
                    <button type="button" style={{ ...buttonStyle, opacity: form.saving ? 0.6 : 1 }} disabled={form.saving} onClick={async () => { if (await form.save()) modalProps.onClose(); }}>Save</button>
                </div>
            </Footer>
        </Root>
    );
}
