/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { anthropicUrl, buildAnthropicBody, buildAnthropicHeaders, parseAnthropicResponse } from "./anthropic";
import { buildOpenAIBody, buildOpenAIHeaders, openAIUrl, parseOpenAIResponse } from "./openai";
import { stripReasoning, stripWrappingQuotes } from "./sanitize";
import { AiRequest, ProviderConfig } from "./types";

export interface PostResult {
    ok: boolean;
    status: number;
    text: string;
}

/** Transport function — injected so dispatch logic stays testable. */
export type PostFn = (url: string, headers: Record<string, string>, body: string) => Promise<PostResult>;

/** Build the request for the configured provider, send it, and parse the reply. */
export async function chat(req: AiRequest, config: ProviderConfig, post: PostFn): Promise<string> {
    let url: string;
    let headers: Record<string, string>;
    let body: unknown;
    let parse: (json: any) => string;

    if (config.provider === "anthropic") {
        url = anthropicUrl(config);
        headers = buildAnthropicHeaders(config);
        body = buildAnthropicBody(req, config);
        parse = parseAnthropicResponse;
    } else {
        url = openAIUrl(config);
        headers = buildOpenAIHeaders(config);
        body = buildOpenAIBody(req, config);
        parse = parseOpenAIResponse;
    }

    const res = await post(url, headers, JSON.stringify(body));
    if (!res.ok) throw new Error(`AI request failed: ${res.status} ${res.text.slice(0, 200)}`);
    // Strip chain-of-thought a reasoning model emits, then any quotes wrapping the reply.
    return stripWrappingQuotes(stripReasoning(parse(JSON.parse(res.text))));
}
