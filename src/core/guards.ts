/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { RawMessage } from "./types";

/** Discord channel type for 1-on-1 DMs. */
export const DM_CHANNEL_TYPE = 1;

export interface GuardContext {
    currentUserId: string;
    /** User IDs auto-reply is turned ON for. Per-DM membership IS the enable. */
    handledIds: Set<string>;
    inFlight: Set<string>;
    channelId: string;
}

/** Pure decision: should this incoming message trigger an AI auto-reply? */
export function shouldHandle(msg: RawMessage, ctx: GuardContext): boolean {
    if (!msg.content || !msg.content.trim()) return false;
    if (msg.isBot) return false;
    if (msg.authorId === ctx.currentUserId) return false;
    if (msg.channelType !== DM_CHANNEL_TYPE) return false;
    if (!ctx.handledIds.has(msg.authorId)) return false;
    if (ctx.inFlight.has(ctx.channelId)) return false;
    return true;
}
