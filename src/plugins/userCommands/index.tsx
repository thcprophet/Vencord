import { sendMessage } from "@utils/discord";
import { ApplicationCommandInputType, ApplicationCommandOptionType, findOption, registerCommand, sendBotMessage, unregisterCommand } from "@api/Commands";
import { definePluginSettings } from "@api/Settings";
import definePlugin, { OptionType } from "@utils/types";
import { ChannelStore, MessageStore, RestAPI, SelectedChannelStore, SelectedGuildStore, UserStore, useState, VoiceStateStore } from "@webpack/common";

interface CommandRule {
    command: string;
    serverId: string;
    message: string;
    addSquareBracketsToVcCapacity?: boolean;
    setMessageAsChannelStatus?: boolean;
    deletePreviousCommand?: boolean;
    updateVcCapacity?: boolean;
}

const DEFAULT_RULES: CommandRule[] = [{
    command: "lfg",
    serverId: "574217343635554305",
    message: "EU competitive Chill\n{link}",
    addSquareBracketsToVcCapacity: false,
    setMessageAsChannelStatus: false,
    deletePreviousCommand: false,
    updateVcCapacity: false
}];

export const settings = definePluginSettings({
    rules: { type: OptionType.CUSTOM, default: DEFAULT_RULES as CommandRule[] },
    editor: { type: OptionType.COMPONENT, component: () => <RulesEditor /> }
});

const normalizeName = (s: string) => s.replace(/^\//, "").toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 32);
const getRules = (): CommandRule[] => (settings.store.rules ?? []).map(rule => ({
    addSquareBracketsToVcCapacity: false,
    setMessageAsChannelStatus: false,
    deletePreviousCommand: false,
    updateVcCapacity: false,
    ...rule
}));

function findRule(name: string, guildId?: string | null) {
    const rules = getRules().filter(r => normalizeName(r.command) === name && r.message.trim());
    return rules.find(r => r.serverId && r.serverId === guildId) ?? rules.find(r => !r.serverId);
}

interface TrackedCommandMessage {
    messageId: string;
    intervalId?: ReturnType<typeof setInterval>;
}

// Latest message per command per text channel. In-memory only, cleared when the plugin stops.
const activeMessages = new Map<string, TrackedCommandMessage>();
const trackerKey = (commandName: string, channelId: string) => `${commandName}:${channelId}`;

function stopTracking(record?: TrackedCommandMessage) {
    if (record?.intervalId) {
        clearInterval(record.intervalId);
        record.intervalId = undefined;
    }
}

function stopAllTracking() {
    for (const record of activeMessages.values()) stopTracking(record);
    activeMessages.clear();
}

const isVoice = (channel: any) => channel?.type === 2 || channel?.type === 13;

function getVoiceCapacity(channelId: string, channel: any, addBrackets: boolean) {
    const count = Object.keys(VoiceStateStore.getVoiceStatesForChannel(channelId) ?? {}).length;
    const limit = channel.userLimit ?? channel.user_limit ?? 0;
    const capacity = `${count}/${limit > 0 ? limit : "∞"}`;
    return addBrackets ? `[${capacity}]` : capacity;
}

// MessageActions.sendMessage resolves to the HTTP response, so the real message is in `body`.
// The fallback only accepts one of our own messages that has already been delivered; the
// last message in the store can be a local "sending" placeholder whose id doesn't exist on Discord.
function resolveSentMessageId(sent: any, channelId: string, content: string): string | undefined {
    const direct = sent?.body?.id ?? sent?.id ?? sent?.message?.id;
    if (direct) return direct;

    const me = UserStore.getCurrentUser()?.id;
    const messages: any[] = MessageStore.getMessages(channelId)?.toArray?.() ?? [];
    for (let i = messages.length - 1; i >= 0; i--) {
        const m = messages[i];
        if (m.author?.id === me && m.state !== "SENDING" && m.state !== "SEND_FAILED" && m.content === content) return m.id;
    }
}

function makeCommand(name: string) {
    return {
        name,
        description: "Custom message command",
        inputType: ApplicationCommandInputType.BUILT_IN,
        predicate: (ctx: any) => !!findRule(name, ctx.guild?.id),
        options: [
            { name: "channel", description: "Channel to link (default: the voice channel you're in)", type: ApplicationCommandOptionType.CHANNEL, required: false },
            { name: "text", description: "Extra text, available as {text} in the message", type: ApplicationCommandOptionType.STRING, required: false }
        ],
        execute: async (args: any, ctx: any) => {
            const reply = (content: string) => { sendBotMessage(ctx.channel.id, { content }); };
            const rule = findRule(name, ctx.guild?.id);
            if (!rule) return reply(`/${name} isn't set up for this server.`);

            const setStatus = !!rule.setMessageAsChannelStatus;
            const addBrackets = !!rule.addSquareBracketsToVcCapacity;
            const deletePrevious = !!rule.deletePreviousCommand;
            const updateVcCapacity = !!rule.updateVcCapacity;
            const hasVcCapacity = /\{vcCapacity\}/.test(rule.message);

            const vars: Record<string, string> = {
                text: findOption<string>(args, "text") ?? "",
                link: "", channel: "", channel_name: "", vcCapacity: ""
            };

            let channel: any = null;
            let channelId: string | null = null;

            if (setStatus || (updateVcCapacity && hasVcCapacity) || /\{(link|channel|channel_name|vcCapacity)\}/.test(rule.message)) {
                channelId = findOption<string>(args, "channel") ?? SelectedChannelStore.getVoiceChannelId() ?? null;
                if (!channelId) return reply("Join a voice channel first, or pick one with `channel:`.");
                channel = ChannelStore.getChannel(channelId);
                if (!channel?.guild_id) return reply("Couldn't find that channel.");
                if (ctx.guild && channel.guild_id !== ctx.guild.id) return reply("That channel is in a different server, so the link wouldn't work here.");

                if (hasVcCapacity) {
                    if (!isVoice(channel)) return reply("The selected channel isn't a voice channel.");
                    vars.vcCapacity = getVoiceCapacity(channelId, channel, addBrackets);
                }

                vars.link = `https://discord.com/channels/${channel.guild_id}/${channel.id}`;
                vars.channel = `<#${channel.id}>`;
                vars.channel_name = channel.name;
            }

            // Channel status uses the message with every placeholder stripped.
            if (setStatus) {
                if (!isVoice(channel)) return reply("The selected channel isn't a voice channel.");
                const statusText = rule.message.replace(/\{[^{}]*\}/g, "").replace(/\s+/g, " ").trim().slice(0, 500);
                if (!statusText) return reply("There is no text available to use as the voice channel status.");
                try {
                    await RestAPI.put({ url: `/channels/${channelId}/voice-status`, body: { status: statusText } });
                } catch (err) {
                    console.error("[userCommands] Failed to update voice channel status:", err);
                    return reply("Couldn't update the voice channel status. Check your permissions and try again.");
                }
            }

            const renderContent = (capacity: string) =>
                rule.message
                    .replace(/\{(link|channel|channel_name|text|vcCapacity)\}/g, (_, key) => key === "vcCapacity" ? capacity : vars[key] ?? "")
                    .trim();

            const content = renderContent(vars.vcCapacity);
            if (!content) return reply("The message for this command is empty.");

            // Send first so a failure leaves the previous message and its updater untouched.
            let sentMessage: any;
            try {
                sentMessage = await sendMessage(ctx.channel.id, { content }, false);
            } catch (err) {
                console.error(`[userCommands] Failed to send /${name}:`, err);
                return reply(`Couldn't send the message for /${name}.`);
            }

            const key = trackerKey(name, ctx.channel.id);
            const previous = activeMessages.get(key);
            if (previous) {
                stopTracking(previous);
                if (deletePrevious) {
                    try {
                        await RestAPI.del({ url: `/channels/${ctx.channel.id}/messages/${previous.messageId}` });
                    } catch (err: any) {
                        console.error(`[userCommands] Failed to delete the previous /${name} message:`, err);
                        reply(`Couldn't delete the previous message for /${name} (${err?.status ?? err?.message ?? "unknown error"}). The new message was still sent.`);
                    }
                }
            }

            const sentMessageId = resolveSentMessageId(sentMessage, ctx.channel.id, content);
            if (!sentMessageId) {
                console.error(`[userCommands] Couldn't obtain the message ID for /${name}.`);
                return;
            }

            const record: TrackedCommandMessage = { messageId: sentMessageId };
            activeMessages.set(key, record);

            if (updateVcCapacity && hasVcCapacity && channelId) {
                const vcId = channelId;
                let lastCapacity = vars.vcCapacity;
                let isUpdating = false;

                record.intervalId = setInterval(async () => {
                    if (activeMessages.get(key) !== record) return stopTracking(record);
                    if (isUpdating) return;
                    isUpdating = true;
                    try {
                        const current = ChannelStore.getChannel(vcId);
                        if (!isVoice(current)) return stopTracking(record);

                        const newCapacity = getVoiceCapacity(vcId, current, addBrackets);
                        if (newCapacity === lastCapacity) return;

                        await RestAPI.patch({
                            url: `/channels/${ctx.channel.id}/messages/${sentMessageId}`,
                            body: { content: renderContent(newCapacity) }
                        });
                        lastCapacity = newCapacity;
                    } catch (err) {
                        console.error(`[userCommands] Failed to update VC capacity for /${name}:`, err);
                        stopTracking(record);
                    } finally {
                        isUpdating = false;
                    }
                }, 10_000);
            }
        }
    };
}

const registered = new Set<string>();
function unregisterAll() {
    for (const name of registered) {
        try { unregisterCommand(name); }
        catch (err) { console.warn(`[userCommands] Command /${name} was already unregistered`, err); }
    }
    registered.clear();
}

function syncCommands() {
    unregisterAll();
    const names = new Set(getRules().filter(rule => rule.message.trim()).map(rule => normalizeName(rule.command)).filter(Boolean));
    for (const name of names) {
        try {
            registerCommand(makeCommand(name) as any, "userCommands");
            registered.add(name);
        } catch (err) {
            console.error(`[userCommands] Couldn't register /${name}`, err);
        }
    }
}

const inputStyle = {
    width: "100%", boxSizing: "border-box" as const, padding: "8px 10px", borderRadius: 4,
    border: "1px solid var(--border-subtle, #3f4147)", background: "var(--input-background, #1e1f22)",
    color: "var(--text-default, var(--text-normal, #dbdee1))", fontSize: 14, fontFamily: "inherit"
};
const buttonStyle = { padding: "8px 12px", borderRadius: 4, border: "none", cursor: "pointer", background: "var(--brand-500, #5865f2)", color: "#fff", fontSize: 14 };
const labelStyle = { fontSize: 12, fontWeight: 600, textTransform: "uppercase" as const, color: "var(--header-secondary, var(--text-muted))", marginBottom: 4 };

function DiscordSwitch({ checked, onChange, label, description }: { checked: boolean; onChange: (value: boolean) => void; label: string; description?: string; }) {
    return (
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: 16, padding: "7px 0" }}>
            <div style={{ minWidth: 0, display: "flex", flexDirection: "column", gap: 2 }}>
                <span style={{ fontSize: 14, color: "var(--header-primary)" }}>{label}</span>
                {description && <span style={{ fontSize: 12, color: "var(--text-muted)", lineHeight: 1.35 }}>{description}</span>}
            </div>
            <button
                type="button"
                role="switch"
                aria-checked={checked}
                aria-label={label}
                onClick={() => onChange(!checked)}
                style={{
                    flex: "0 0 auto", width: 40, height: 24, padding: 3, border: 0, borderRadius: 999,
                    background: checked ? "var(--status-positive, #23a55a)" : "var(--background-modifier-accent, #4e5058)",
                    cursor: "pointer", display: "flex", alignItems: "center",
                    justifyContent: checked ? "flex-end" : "flex-start", transition: "background 120ms ease"
                }}
            >
                <span style={{ width: 18, height: 18, borderRadius: "50%", background: "#fff", boxShadow: "0 1px 2px #0005" }} />
            </button>
        </div>
    );
}

export function RulesEditor() {
    const [rules, setRules] = useState<CommandRule[]>(() => getRules());
    const commit = (next: CommandRule[]) => {
        setRules(next);
        settings.store.rules = next;
        syncCommands();
    };
    const edit = (index: number, patch: Partial<CommandRule>) => commit(rules.map((rule, i) => i === index ? { ...rule, ...patch } : rule));
    const remove = (index: number) => commit(rules.filter((_, i) => i !== index));
    const add = () => commit([...rules, {
        command: "", serverId: "", message: "", addSquareBracketsToVcCapacity: false,
        setMessageAsChannelStatus: false, deletePreviousCommand: false, updateVcCapacity: false
    }]);

    return (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            <div style={{ fontSize: 13, color: "var(--text-default, var(--text-normal))", lineHeight: 1.4 }}>
                Variables: <code>{"{link}"}</code> voice-channel link, <code>{"{channel}"}</code> channel mention, <code>{"{channel_name}"}</code> channel name, <code>{"{text}"}</code> optional text argument, <code>{"{vcCapacity}"}</code> voice-channel capacity.
                <br />Same command name + different server ID = different message per server. Leave the server ID empty to use it everywhere.
            </div>
            {rules.map((rule, i) => {
                const duplicate = rules.some((other, j) => j !== i && normalizeName(other.command) === normalizeName(rule.command) && other.serverId === rule.serverId);
                return (
                    <div key={i} style={{ display: "flex", flexDirection: "column", gap: 8, padding: 12, borderRadius: 8, border: "1px solid var(--border-subtle, #3f4147)" }}>
                        <div style={{ display: "flex", gap: 8 }}>
                            <div style={{ flex: 1 }}>
                                <div style={labelStyle}>Command</div>
                                <input style={inputStyle} placeholder="lfg" value={rule.command} onChange={event => edit(i, { command: normalizeName(event.currentTarget.value) })} />
                            </div>
                            <div style={{ flex: 2 }}>
                                <div style={labelStyle}>Server ID (empty = all)</div>
                                <div style={{ display: "flex", gap: 6 }}>
                                    <input style={inputStyle} placeholder="all servers" value={rule.serverId} onChange={event => edit(i, { serverId: event.currentTarget.value.replace(/\D/g, "") })} />
                                    <button style={{ ...buttonStyle, whiteSpace: "nowrap" }} onClick={() => {
                                        const id = SelectedGuildStore.getGuildId();
                                        if (id) edit(i, { serverId: id });
                                    }}>This server</button>
                                </div>
                            </div>
                        </div>
                        <div>
                            <div style={labelStyle}>Message</div>
                            <textarea style={{ ...inputStyle, minHeight: 70, resize: "vertical" }} placeholder={"EU competitive Chill\n{link}"} value={rule.message} onChange={event => edit(i, { message: event.currentTarget.value })} />
                        </div>
                        <div style={{ borderTop: "1px solid var(--border-subtle)", paddingTop: 6 }}>
                            <DiscordSwitch label="Add square brackets to vcCapacity" checked={!!rule.addSquareBracketsToVcCapacity} onChange={value => edit(i, { addSquareBracketsToVcCapacity: value })} />
                            <DiscordSwitch label="Set message as channel status" checked={!!rule.setMessageAsChannelStatus} onChange={value => edit(i, { setMessageAsChannelStatus: value })} />
                            <DiscordSwitch label="Delete previous command" checked={!!rule.deletePreviousCommand} onChange={value => edit(i, { deletePreviousCommand: value })} />
                            <DiscordSwitch label="Update VC Capacity" description="Refresh the {vcCapacity} value while the message is active." checked={!!rule.updateVcCapacity} onChange={value => edit(i, { updateVcCapacity: value })} />
                        </div>
                        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                            <div style={{ fontSize: 12, color: duplicate ? "#f23f42" : "var(--text-muted)" }}>
                                {duplicate ? "Duplicate command + server: only the first one is used." : rule.command ? `Registered as /${normalizeName(rule.command)}` : "Enter a command name"}
                            </div>
                            <button style={{ ...buttonStyle, background: "#da373c" }} onClick={() => remove(i)}>Delete</button>
                        </div>
                    </div>
                );
            })}
            <div><button style={buttonStyle} onClick={add}>+ Add command</button></div>
        </div>
    );
}

export default definePlugin({
    name: "userCommands",
    description: "Create your own slash commands (with per-server messages) from the plugin settings",
    authors: [{ name: "thcProphet", id: 828010614349365288n }],
    settings,
    start() { syncCommands(); },
    stop() { unregisterAll(); stopAllTracking(); }
});