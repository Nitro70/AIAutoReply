/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ProviderConfig } from "./types";

const DEFAULT_BASE = "https://api.openai.com/v1";

export function buildOpenAIBody(req: AiRequest, config: ProviderConfig) {
    return {
        model: config.model,
        max_tokens: config.maxTokens,
        messages: [{ role: "system", content: req.system }, ...req.messages]
    };
}

export function buildOpenAIHeaders(config: ProviderConfig): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = config.apiKey.trim();
    if (key) headers.Authorization = `Bearer ${key}`;
    return headers;
}

export function openAIUrl(config: ProviderConfig): string {
    const base = (config.baseUrl.trim() || DEFAULT_BASE).replace(/\/+$/, "");
    return `${base}/chat/completions`;
}

export function parseOpenAIResponse(json: any): string {
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("OpenAI: no content in response");
    return content.trim();
}
