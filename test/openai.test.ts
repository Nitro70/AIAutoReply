import { describe, expect, it } from "vitest";

import { buildOpenAIBody, buildOpenAIHeaders, openAIUrl, parseOpenAIResponse } from "../src/core/openai";
import { AiRequest, ProviderConfig } from "../src/core/types";

const config: ProviderConfig = {
    provider: "openai",
    baseUrl: "https://api.openai.com/v1/",
    model: "gpt-4o-mini",
    apiKey: "sk-test",
    maxTokens: 256
};
const req: AiRequest = { system: "SYS", messages: [{ role: "user", content: "hi" }] };

describe("openai", () => {
    it("builds a body with the system message prepended", () => {
        expect(buildOpenAIBody(req, config)).toEqual({
            model: "gpt-4o-mini",
            max_tokens: 256,
            messages: [
                { role: "system", content: "SYS" },
                { role: "user", content: "hi" }
            ]
        });
    });
    it("adds a bearer header when a key is set", () => {
        expect(buildOpenAIHeaders(config).Authorization).toBe("Bearer sk-test");
    });
    it("omits the bearer header for local/no-key servers", () => {
        expect(buildOpenAIHeaders({ ...config, apiKey: "" }).Authorization).toBeUndefined();
    });
    it("builds the completions url without a double slash", () => {
        expect(openAIUrl(config)).toBe("https://api.openai.com/v1/chat/completions");
    });
    it("falls back to the public OpenAI base when baseUrl is blank", () => {
        expect(openAIUrl({ ...config, baseUrl: "" })).toBe("https://api.openai.com/v1/chat/completions");
        expect(openAIUrl({ ...config, baseUrl: "   " })).toBe("https://api.openai.com/v1/chat/completions");
    });
    it("parses the assistant content (trimmed)", () => {
        expect(parseOpenAIResponse({ choices: [{ message: { content: " hello " } }] })).toBe("hello");
    });
    it("throws on a malformed response", () => {
        expect(() => parseOpenAIResponse({})).toThrow();
    });
});
