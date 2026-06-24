/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { sendMessage } from "@utils/discord";
import { ChannelStore, MessageStore, UserStore } from "@webpack/common";

import { conversationKey } from "./conversation";
import { chat } from "./core/chat";
import { buildContext, DEFAULT_HISTORY_LIMIT } from "./core/context";
import { shouldHandle } from "./core/guards";
import { RawMessage } from "./core/types";
import { readChannelHistory } from "./history";
import { post } from "./request";
import { getHandledFriends, getProviderConfig, settings } from "./settings";

const logger = new Logger("AIAutoReply");
const inFlight = new Set<string>();

export async function handleMessageCreate({ message, optimistic }: { message: any; optimistic: boolean; }) {
    if (optimistic) return;

    const channelId: string = message.channel_id;
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return;

    const currentUser = UserStore.getCurrentUser();
    if (!currentUser) return;
    const currentUserId = currentUser.id;

    const handled = getHandledFriends();

    const raw: RawMessage = {
        authorId: message.author?.id ?? "",
        isBot: Boolean(message.author?.bot),
        content: message.content ?? "",
        channelType: channel.type
    };

    const convKey = conversationKey(channel);

    if (!shouldHandle(raw, {
        currentUserId,
        handledIds: new Set(handled.map(f => f.id)),
        inFlight,
        channelId,
        conversationKey: convKey,
        allowGroupDms: settings.store.allowGroupDms
    })) return;

    inFlight.add(channelId);
    try {
        const config = getProviderConfig();
        if (!config.model.trim()) {
            logger.warn("No model configured — skipping reply.");
            return;
        }

        const history = readChannelHistory(channelId);
        // The just-received message may not be in the store yet — make sure it is.
        const stored = (MessageStore.getMessages(channelId)?._array ?? []) as any[];
        if (!stored.some(m => m.id === message.id)) {
            history.push({ authorId: raw.authorId, content: raw.content });
        }

        const friend = handled.find(f => f.id === convKey);
        const request = buildContext({
            history,
            currentUserId,
            globalInstruction: settings.store.globalInstruction,
            friendAddon: friend?.addon ?? "",
            limit: DEFAULT_HISTORY_LIMIT,
            replyLength: settings.store.replyLength
        });

        const reply = await chat(request, config, post);
        if (reply.trim()) sendMessage(channelId, { content: reply });
    } catch (e) {
        logger.error("Failed to generate or send reply:", e);
    } finally {
        inFlight.delete(channelId);
    }
}
