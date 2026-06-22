/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

/**
 * Strip chain-of-thought reasoning that "thinking" models (Qwen3, DeepSeek-R1, …)
 * emit wrapped in <think>/<thinking> tags, so only the final answer is sent.
 * Handles complete blocks, a dangling close tag (when the opening was truncated),
 * and a lone unclosed opening (model cut off mid-thought).
 */
export function stripReasoning(text: string): string {
    let out = text;
    // Complete reasoning blocks.
    out = out.replace(/<think(?:ing)?>[\s\S]*?<\/think(?:ing)?>/gi, "");
    // Dangling close tag with no opening: drop everything up to and including it.
    const dangling = out.match(/[\s\S]*<\/think(?:ing)?>/i);
    if (dangling) out = out.slice(dangling[0].length);
    // Lone opening with no close: drop from the tag to the end.
    out = out.replace(/<think(?:ing)?>[\s\S]*$/i, "");
    return out.trim();
}

const QUOTE_PAIRS: Array<[string, string]> = [
    ['"', '"'],
    ["'", "'"],
    ["“", "”"], // “ ”
    ["‘", "’"]  // ‘ ’
];

/**
 * Remove a single pair of quotes that wraps the ENTIRE message — models often quote
 * their reply as if reciting it. Only strips when the quote chars don't also appear
 * inside, so messages with multiple quoted segments or contractions are left intact.
 */
export function stripWrappingQuotes(text: string): string {
    const t = text.trim();
    for (const [open, close] of QUOTE_PAIRS) {
        if (t.length >= open.length + close.length && t.startsWith(open) && t.endsWith(close)) {
            const inner = t.slice(open.length, t.length - close.length);
            if (!inner.includes(open) && !inner.includes(close)) return inner.trim();
        }
    }
    return t;
}
