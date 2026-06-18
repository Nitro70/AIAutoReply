/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { sendMessage } from "@utils/discord";
import { ChannelStore, MessageStore, UserStore } from "@webpack/common";

import { chat } from "./core/chat";
import { buildContext, RawHistoryMessage } from "./core/context";
import { shouldHandle } from "./core/guards";
import { ProviderConfig, ProviderType, RawMessage } from "./core/types";
import { post } from "./request";
import { getHandledFriends, settings } from "./settings";

const logger = new Logger("AIAutoReply");
const inFlight = new Set<string>();
const HISTORY_LIMIT = 15;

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

    if (!shouldHandle(raw, {
        enabled: settings.store.enabled,
        currentUserId,
        handledIds: new Set(handled.map(f => f.id)),
        inFlight,
        channelId
    })) return;

    inFlight.add(channelId);
    try {
        const config: ProviderConfig = {
            provider: settings.store.provider as ProviderType,
            baseUrl: settings.store.baseUrl,
            model: settings.store.model,
            apiKey: settings.store.apiKey,
            maxTokens: settings.store.maxTokens
        };
        if (!config.model.trim()) {
            logger.warn("No model configured — skipping reply.");
            return;
        }

        const stored = (MessageStore.getMessages(channelId)?._array ?? []) as any[];
        const history: RawHistoryMessage[] = stored.map(m => ({ authorId: m.author?.id ?? "", content: m.content ?? "" }));
        // The just-received message may not be in the store yet — make sure it is.
        if (!stored.some(m => m.id === message.id)) {
            history.push({ authorId: raw.authorId, content: raw.content });
        }

        const friend = handled.find(f => f.id === raw.authorId);
        const request = buildContext({
            history,
            currentUserId,
            globalInstruction: settings.store.globalInstruction,
            friendAddon: friend?.addon ?? "",
            limit: HISTORY_LIMIT
        });

        const reply = await chat(request, config, post);
        if (reply.trim()) sendMessage(channelId, { content: reply });
    } catch (e) {
        logger.error("Failed to generate or send reply:", e);
    } finally {
        inFlight.delete(channelId);
    }
}
