/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type ProviderType = "openai" | "anthropic";

/** One entry in the user's handled-friends list. */
export interface HandledFriend {
    id: string;
    /** Optional per-friend instruction stacked on top of the global base. */
    addon: string;
}

/** A chat turn sent to the AI. */
export interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}

/** A fully-built request for a provider. */
export interface AiRequest {
    system: string;
    messages: ChatMessage[];
}

/** Minimal fields read off a raw gateway MESSAGE_CREATE payload. */
export interface RawMessage {
    authorId: string;
    isBot: boolean;
    content: string;
    channelType: number;
}

/** Provider connection settings. */
export interface ProviderConfig {
    provider: ProviderType;
    baseUrl: string;
    model: string;
    apiKey: string;
    maxTokens: number;
}
