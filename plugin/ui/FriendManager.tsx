/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Divider } from "@components/Divider";
import { Flex } from "@components/Flex";
import { Button, ChannelStore, Forms, RelationshipStore, TextInput, useState, UserStore } from "@webpack/common";

import { GROUP_DM_CHANNEL_TYPE } from "../core/guards";
import { getHandledFriends, setHandledFriends, settings } from "../settings";

function displayName(user: any, fallback: string): string {
    if (!user) return fallback;
    return user.globalName ?? user.username ?? fallback;
}

/** Label for a handled entry: a friend's name (1-on-1 DMs) or the group DM's name. */
function entryLabel(id: string): string {
    const channel = ChannelStore.getChannel(id);
    if (channel?.type === GROUP_DM_CHANNEL_TYPE) {
        return channel.name || channel.rawRecipients?.map((r: any) => r.username).join(", ") || "Group DM";
    }
    return displayName(UserStore.getUser(id), id);
}

export function FriendManager() {
    // Re-render whenever the list changes anywhere (here or via the chat-bar toggle).
    // Read/write the persisted store as the single source of truth so concurrent edits
    // never clobber each other (which previously wiped per-friend instructions).
    settings.use(["handledFriendsJson"]);
    const [search, setSearch] = useState("");

    const friends = getHandledFriends();

    function add(id: string) {
        const list = getHandledFriends();
        if (list.some(f => f.id === id)) return;
        setHandledFriends([...list, { id, addon: "" }]);
        setSearch("");
    }
    function remove(id: string) {
        setHandledFriends(getHandledFriends().filter(f => f.id !== id));
    }
    function setAddon(id: string, addon: string) {
        setHandledFriends(getHandledFriends().map(f => (f.id === id ? { ...f, addon } : f)));
    }

    const handledIds = new Set(friends.map(f => f.id));
    const q = search.trim().toLowerCase();
    const results = q
        ? RelationshipStore.getFriendIDs()
            .map(id => UserStore.getUser(id))
            .filter(u => u && !handledIds.has(u.id))
            .filter(u => displayName(u, "").toLowerCase().includes(q) || (u.username ?? "").toLowerCase().includes(q))
            .slice(0, 8)
        : [];

    return (
        <section>
            <Forms.FormTitle>Friends auto-reply is ON for</Forms.FormTitle>
            <Forms.FormText>Anyone in this list gets AI auto-replies. Add them here, or just open their DM and click the 🤖 chat-bar button. Each can have its own extra instructions.</Forms.FormText>

            <TextInput value={search} onChange={setSearch} placeholder="Search friends…" />
            {results.map(u => (
                <Flex key={u.id} style={{ alignItems: "center", gap: "8px", marginTop: "4px" }}>
                    <Forms.FormText style={{ flex: 1 }}>{displayName(u, u.id)} ({u.username})</Forms.FormText>
                    <Button size={Button.Sizes.SMALL} onClick={() => add(u.id)}>Add</Button>
                </Flex>
            ))}

            <Divider style={{ margin: "12px 0" }} />

            {friends.length === 0 && <Forms.FormText>No friends added yet.</Forms.FormText>}
            {friends.map(f => {
                return (
                    <div key={f.id} style={{ marginBottom: "10px" }}>
                        <Flex style={{ alignItems: "center", gap: "8px" }}>
                            <Forms.FormTitle style={{ flex: 1, margin: 0 }}>{entryLabel(f.id)}</Forms.FormTitle>
                            <Button size={Button.Sizes.SMALL} color={Button.Colors.RED} onClick={() => remove(f.id)}>Remove</Button>
                        </Flex>
                        <TextInput
                            value={f.addon}
                            onChange={(v: string) => setAddon(f.id, v)}
                            placeholder="Optional per-friend instructions (e.g. be flirty, pretend you're a pirate)"
                        />
                    </div>
                );
            })}
        </section>
    );
}
