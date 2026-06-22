/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { RawMessage } from "./types";

/** Discord channel type for 1-on-1 DMs. */
export const DM_CHANNEL_TYPE = 1;
/** Discord channel type for group DMs. */
export const GROUP_DM_CHANNEL_TYPE = 3;

export interface GuardContext {
    currentUserId: string;
    /** Conversation keys auto-reply is turned ON for. Membership IS the enable. */
    handledIds: Set<string>;
    inFlight: Set<string>;
    channelId: string;
    /** Recipient user id for a 1-on-1 DM, or the channel id for a group DM. */
    conversationKey: string;
    /** Whether group DMs are eligible (off → only 1-on-1 DMs are handled). */
    allowGroupDms: boolean;
}

/** Pure decision: should this incoming message trigger an AI auto-reply? */
export function shouldHandle(msg: RawMessage, ctx: GuardContext): boolean {
    if (!msg.content || !msg.content.trim()) return false;
    if (msg.isBot) return false;
    if (msg.authorId === ctx.currentUserId) return false;

    const isDm = msg.channelType === DM_CHANNEL_TYPE;
    const isGroupDm = msg.channelType === GROUP_DM_CHANNEL_TYPE;
    if (!isDm && !(isGroupDm && ctx.allowGroupDms)) return false;

    if (!ctx.handledIds.has(ctx.conversationKey)) return false;
    if (ctx.inFlight.has(ctx.channelId)) return false;
    return true;
}
