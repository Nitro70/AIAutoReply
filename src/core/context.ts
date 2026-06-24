/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ChatMessage } from "./types";

/** Default number of recent messages sent to the AI as context. */
export const DEFAULT_HISTORY_LIMIT = 15;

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
    /** Reply-length preference: "one" | "short" | "medium" | "none"/undefined. */
    replyLength?: string;
}

/** A forceful, explicit brevity instruction for the chosen reply length (or "" for none). */
export function lengthInstruction(replyLength?: string): string {
    switch (replyLength) {
        case "one":
            return "\n\nReply with ONE short sentence only — nothing more.";
        case "short":
            return "\n\nKeep your reply very brief: at most 1–2 short sentences. " +
                "Do NOT write paragraphs, bullet points, numbered lists, or long explanations.";
        case "medium":
            return "\n\nKeep your reply to a few sentences at most.";
        default:
            return "";
    }
}

/** Global base instruction, optionally stacked with a per-friend add-on. */
export function buildSystemPrompt(globalInstruction: string, friendAddon: string): string {
    const base = (globalInstruction ?? "").trim();
    const addon = (friendAddon ?? "").trim();
    if (!addon) return base;
    return `${base}\n\n--- Additional instructions for this person ---\n${addon}`;
}

export interface BuildCommandArgs extends BuildContextArgs {
    /** The user's free-form directive for the AI's next message. */
    directive: string;
}

const DIRECTIVE_FRAMING =
    "\n\n--- Task for your NEXT message ---\n" +
    "Write a single message to send next in this DM that accomplishes the directive below, " +
    "staying in your established voice and tone. Do not quote, restate, or mention the directive itself — " +
    "just write the message.\nDirective: ";

const OUTPUT_RULE =
    "\n\nOutput only the message text to send, nothing else. Do NOT wrap your whole message " +
    "in quotation marks — use quotation marks only when you are genuinely quoting something.";

/** Build the {system, messages} request body inputs from raw history. */
export function buildContext(args: BuildContextArgs): AiRequest {
    const { history, currentUserId, globalInstruction, friendAddon, limit } = args;

    const mapped = history
        .filter(m => m.content && m.content.trim())
        .slice(-limit)
        .map(m => ({
            role: (m.authorId === currentUserId ? "assistant" : "user") as ChatMessage["role"],
            content: m.content
        }));

    // Merge consecutive same-role turns into one. Several providers reject 2+
    // consecutive same-role messages (e.g. Groq: "Cannot have 2 or more assistant
    // messages at the end of the list"); merging keeps the conversation alternating.
    const messages: ChatMessage[] = [];
    for (const m of mapped) {
        const last = messages[messages.length - 1];
        if (last && last.role === m.role) {
            last.content += "\n" + m.content;
        } else {
            messages.push({ role: m.role, content: m.content });
        }
    }

    return {
        system: buildSystemPrompt(globalInstruction, friendAddon) + OUTPUT_RULE + lengthInstruction(args.replyLength),
        messages
    };
}

/**
 * Like buildContext, but appends a (trimmed) directive the AI must satisfy in its
 * next message. The conversation `messages` are otherwise unchanged. When there is
 * no history (e.g. "ignore conversation"), falls back to a single directive user
 * turn so the chat API still receives a non-empty, valid message list.
 */
export function buildCommandRequest(args: BuildCommandArgs): AiRequest {
    const base = buildContext(args);
    const directive = args.directive.trim();
    return {
        system: base.system + DIRECTIVE_FRAMING + directive,
        messages: base.messages.length > 0
            ? base.messages
            : [{ role: "user", content: directive }]
    };
}
