/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ProviderConfig } from "./types";

const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_BASE = "https://api.anthropic.com";

export function buildAnthropicBody(req: AiRequest, config: ProviderConfig) {
    return {
        model: config.model,
        max_tokens: config.maxTokens,
        system: req.system,
        messages: req.messages
    };
}

export function buildAnthropicHeaders(config: ProviderConfig): Record<string, string> {
    return {
        "Content-Type": "application/json",
        "x-api-key": config.apiKey.trim(),
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-dangerous-direct-browser-access": "true"
    };
}

export function anthropicUrl(config: ProviderConfig): string {
    const base = (config.baseUrl.trim() || DEFAULT_BASE).replace(/\/+$/, "");
    return `${base}/v1/messages`;
}

export function parseAnthropicResponse(json: any): string {
    const text = json?.content?.[0]?.text;
    if (typeof text !== "string") throw new Error("Anthropic: no text in response");
    return text.trim();
}
