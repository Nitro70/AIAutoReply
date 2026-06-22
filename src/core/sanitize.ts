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
