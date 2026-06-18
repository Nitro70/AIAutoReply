import { describe, expect, it } from "vitest";

import { anthropicUrl, buildAnthropicBody, buildAnthropicHeaders, parseAnthropicResponse } from "../src/core/anthropic";
import { AiRequest, ProviderConfig } from "../src/core/types";

const config: ProviderConfig = {
    provider: "anthropic",
    baseUrl: "",
    model: "claude-3-5-sonnet-20241022",
    apiKey: "ak-test",
    maxTokens: 256
};
const req: AiRequest = { system: "SYS", messages: [{ role: "user", content: "hi" }] };

describe("anthropic", () => {
    it("builds a body with a top-level system field", () => {
        expect(buildAnthropicBody(req, config)).toEqual({
            model: "claude-3-5-sonnet-20241022",
            max_tokens: 256,
            system: "SYS",
            messages: [{ role: "user", content: "hi" }]
        });
    });
    it("sets the api key and version headers", () => {
        const h = buildAnthropicHeaders(config);
        expect(h["x-api-key"]).toBe("ak-test");
        expect(h["anthropic-version"]).toBe("2023-06-01");
        expect(h["anthropic-dangerous-direct-browser-access"]).toBe("true");
    });
    it("defaults the base url to the public api", () => {
        expect(anthropicUrl(config)).toBe("https://api.anthropic.com/v1/messages");
    });
    it("honors a custom base url", () => {
        expect(anthropicUrl({ ...config, baseUrl: "http://localhost:8080/" })).toBe("http://localhost:8080/v1/messages");
    });
    it("parses the first text block (trimmed)", () => {
        expect(parseAnthropicResponse({ content: [{ type: "text", text: " hey " }] })).toBe("hey");
    });
    it("throws on a malformed response", () => {
        expect(() => parseAnthropicResponse({})).toThrow();
    });
});
