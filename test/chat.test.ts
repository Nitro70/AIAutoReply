import { describe, expect, it, vi } from "vitest";

import { chat, PostFn } from "../src/core/chat";
import { AiRequest, ProviderConfig } from "../src/core/types";

const req: AiRequest = { system: "SYS", messages: [{ role: "user", content: "hi" }] };

describe("chat", () => {
    it("routes openai requests and returns parsed content", async () => {
        const post: PostFn = vi.fn(async (url, _headers, body) => {
            expect(url).toContain("/chat/completions");
            expect(JSON.parse(body).messages[0]).toEqual({ role: "system", content: "SYS" });
            return { ok: true, status: 200, text: JSON.stringify({ choices: [{ message: { content: "hi there" } }] }) };
        });
        const config: ProviderConfig = { provider: "openai", baseUrl: "https://x/v1", model: "m", apiKey: "k", maxTokens: 10 };
        expect(await chat(req, config, post)).toBe("hi there");
    });

    it("routes anthropic requests and returns parsed text", async () => {
        const post: PostFn = vi.fn(async url => {
            expect(url).toContain("/v1/messages");
            return { ok: true, status: 200, text: JSON.stringify({ content: [{ type: "text", text: "yo" }] }) };
        });
        const config: ProviderConfig = { provider: "anthropic", baseUrl: "", model: "m", apiKey: "k", maxTokens: 10 };
        expect(await chat(req, config, post)).toBe("yo");
    });

    it("throws on a non-ok response", async () => {
        const post: PostFn = async () => ({ ok: false, status: 401, text: "unauthorized" });
        const config: ProviderConfig = { provider: "openai", baseUrl: "https://x/v1", model: "m", apiKey: "", maxTokens: 10 };
        await expect(chat(req, config, post)).rejects.toThrow(/401/);
    });
});
