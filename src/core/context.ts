/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ChatMessage } from "./types";

export interface RawHistoryMessage {
    authorId: string;
    content: string;
}

export interface BuildContextArgs {
    /** Oldest -> newest. */
    history: RawHistoryMessage[];
    currentUserId: string;
    globalInstruction: string;
    friendAddon: string;
    limit: number;
}

/** Global base instruction, optionally stacked with a per-friend add-on. */
export function buildSystemPrompt(globalInstruction: string, friendAddon: string): string {
    const base = (globalInstruction ?? "").trim();
    const addon = (friendAddon ?? "").trim();
    if (!addon) return base;
    return `${base}\n\n--- Additional instructions for this person ---\n${addon}`;
}

/** Build the {system, messages} request body inputs from raw history. */
export function buildContext(args: BuildContextArgs): AiRequest {
    const { history, currentUserId, globalInstruction, friendAddon, limit } = args;

    const messages: ChatMessage[] = history
        .filter(m => m.content && m.content.trim())
        .slice(-limit)
        .map(m => ({
            role: m.authorId === currentUserId ? "assistant" : "user",
            content: m.content
        }));

    return {
        system: buildSystemPrompt(globalInstruction, friendAddon),
        messages
    };
}
