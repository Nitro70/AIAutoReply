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

function countOccurrences(s: string, sub: string): number {
    let n = 0;
    let i = s.indexOf(sub);
    while (i !== -1) {
        n++;
        i = s.indexOf(sub, i + sub.length);
    }
    return n;
}

/**
 * Remove a pair of quotes the model wrapped around its message — models often quote
 * their reply as if reciting it, sometimes with emojis/text trailing after the close
 * quote ("hi there." 🎮). Strips the opening quote and its match only when the quote
 * opens the message and the pair occurs exactly once, so messages with multiple quoted
 * segments or contractions are left intact.
 */
export function stripWrappingQuotes(text: string): string {
    let t = text.trim();
    for (const [open, close] of QUOTE_PAIRS) {
        if (!t.startsWith(open)) continue;
        if (open === close) {
            // Straight quote: exactly two total (the wrapping pair) → remove both.
            if (countOccurrences(t, open) === 2) {
                const last = t.lastIndexOf(open);
                t = (t.slice(open.length, last) + t.slice(last + open.length)).trim();
            }
        } else {
            // Smart quotes: one of each → remove the opener and its closer.
            if (countOccurrences(t, open) === 1 && countOccurrences(t, close) === 1) {
                const closeIdx = t.indexOf(close);
                if (closeIdx > 0) t = (t.slice(open.length, closeIdx) + t.slice(closeIdx + close.length)).trim();
            }
        }
    }
    return t;
}
