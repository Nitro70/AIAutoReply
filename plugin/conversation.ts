/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { GROUP_DM_CHANNEL_TYPE } from "./core/guards";

/**
 * The handled-list / cutoff key for a channel: the recipient user id for a 1-on-1
 * DM, or the channel id for a group DM (which has no single recipient). Returns ""
 * if neither can be determined.
 */
export function conversationKey(channel: any): string {
    if (!channel) return "";
    if (channel.type === GROUP_DM_CHANNEL_TYPE) return String(channel.id ?? "");
    return channel.getRecipientId?.() ?? channel.recipients?.[0] ?? "";
}
