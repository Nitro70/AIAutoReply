/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { HandledFriend, ProviderConfig, ProviderType } from "./core/types";
import { FriendManager } from "./ui/FriendManager";

export const settings = definePluginSettings({
    provider: {
        type: OptionType.SELECT,
        description: "AI provider",
        options: [
            { label: "OpenAI-compatible (OpenAI, Ollama, LM Studio, OpenRouter, ...)", value: "openai", default: true },
            { label: "Anthropic (Claude)", value: "anthropic" }
        ]
    },
    baseUrl: {
        type: OptionType.STRING,
        description: "API base URL — leave blank to use the selected provider's default. OpenAI: https://api.openai.com/v1 · Ollama: http://localhost:11434/v1 · Anthropic: https://api.anthropic.com",
        default: ""
    },
    model: {
        type: OptionType.STRING,
        description: "Model name (e.g. gpt-4o-mini, llama3, claude-3-5-sonnet-20241022)",
        default: "gpt-4o-mini"
    },
    apiKey: {
        type: OptionType.STRING,
        description: "API key (leave blank for local/no-key servers)",
        default: ""
    },
    maxTokens: {
        type: OptionType.NUMBER,
        description: "Maximum tokens in the AI reply (hard cap)",
        default: 512
    },
    replyLength: {
        type: OptionType.SELECT,
        description: "How long replies should be (adds a firm length rule to the prompt)",
        options: [
            { label: "1 short sentence", value: "one" },
            { label: "1–2 sentences (recommended)", value: "short", default: true },
            { label: "A few sentences", value: "medium" },
            { label: "No length limit", value: "none" }
        ]
    },
    allowGroupDms: {
        type: OptionType.BOOLEAN,
        description: "Also allow the 🤖 toggle in group DMs (off = only normal 1-on-1 DMs)",
        default: false
    },
    globalInstruction: {
        type: OptionType.STRING,
        description: "Global base instruction, always applied",
        default: "You are replying on my behalf in a Discord DM. Reply naturally and briefly to any message as if you were me."
    },
    handledFriendsJson: {
        type: OptionType.STRING,
        description: "Internal storage for the handled-friends list — use the picker below, do not edit by hand",
        hidden: true,
        default: "[]"
    },
    contextCutoffJson: {
        type: OptionType.STRING,
        description: "Internal: per-DM 'forget before' markers — managed by the Clear context button",
        hidden: true,
        default: "{}"
    },
    friends: {
        type: OptionType.COMPONENT,
        component: FriendManager
    }
});

export function getHandledFriends(): HandledFriend[] {
    try {
        const parsed = JSON.parse(settings.store.handledFriendsJson || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function setHandledFriends(list: HandledFriend[]): void {
    settings.store.handledFriendsJson = JSON.stringify(list);
}

/** Is auto-reply currently turned on for this user? */
export function isHandled(userId: string): boolean {
    return getHandledFriends().some(f => f.id === userId);
}

/** Flip auto-reply on/off for a single user (used by the per-DM chat-bar button). */
export function toggleHandled(userId: string): void {
    const list = getHandledFriends();
    if (list.some(f => f.id === userId)) {
        setHandledFriends(list.filter(f => f.id !== userId));
    } else {
        setHandledFriends([...list, { id: userId, addon: "" }]);
    }
}

function getContextCutoffs(): Record<string, string> {
    try {
        const parsed = JSON.parse(settings.store.contextCutoffJson || "{}");
        return parsed && typeof parsed === "object" ? parsed : {};
    } catch {
        return {};
    }
}

/** The "forget everything before" message-id marker for a DM channel, if set. */
export function getContextCutoff(channelId: string): string | undefined {
    return getContextCutoffs()[channelId];
}

/** Mark a DM so only messages newer than `messageId` are used as AI context. */
export function setContextCutoff(channelId: string, messageId: string): void {
    const all = getContextCutoffs();
    all[channelId] = messageId;
    settings.store.contextCutoffJson = JSON.stringify(all);
}

/** Build the provider connection config from the current settings. */
export function getProviderConfig(): ProviderConfig {
    return {
        provider: settings.store.provider as ProviderType,
        baseUrl: settings.store.baseUrl,
        model: settings.store.model,
        apiKey: settings.store.apiKey,
        maxTokens: settings.store.maxTokens
    };
}
