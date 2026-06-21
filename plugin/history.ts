/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { MessageStore } from "@webpack/common";

import { RawHistoryMessage } from "./core/context";

/** Read the cached messages for a channel as plain {authorId, content} history (oldest→newest). */
export function readChannelHistory(channelId: string): RawHistoryMessage[] {
    const stored = (MessageStore.getMessages(channelId)?._array ?? []) as any[];
    return stored.map(m => ({ authorId: m.author?.id ?? "", content: m.content ?? "" }));
}
