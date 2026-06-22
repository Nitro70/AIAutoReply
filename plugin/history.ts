/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { MessageStore } from "@webpack/common";

import { RawHistoryMessage } from "./core/context";
import { dropBeforeCutoff } from "./core/cutoff";
import { getContextCutoff } from "./settings";

/**
 * Read the cached messages for a channel as plain {authorId, content} history
 * (oldest→newest). If the DM has a "Clear context" cutoff, messages at or before
 * that point are dropped so only the conversation from then on is used.
 */
export function readChannelHistory(channelId: string): RawHistoryMessage[] {
    const stored = (MessageStore.getMessages(channelId)?._array ?? []) as any[];
    const withId = stored.map(m => ({
        id: String(m.id ?? ""),
        authorId: m.author?.id ?? "",
        content: m.content ?? ""
    }));
    return dropBeforeCutoff(withId, getContextCutoff(channelId))
        .map(({ authorId, content }) => ({ authorId, content }));
}
