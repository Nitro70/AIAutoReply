import { describe, expect, it } from "vitest";

import { buildContext, buildSystemPrompt } from "../src/core/context";

describe("buildSystemPrompt", () => {
    it("returns just the base when there is no addon", () => {
        expect(buildSystemPrompt("BASE", "")).toBe("BASE");
        expect(buildSystemPrompt("BASE", "   ")).toBe("BASE");
    });
    it("appends the addon after the base", () => {
        const out = buildSystemPrompt("BASE", "be a pirate");
        expect(out).toContain("BASE");
        expect(out).toContain("be a pirate");
        expect(out.indexOf("BASE")).toBeLessThan(out.indexOf("be a pirate"));
    });
});

describe("buildContext", () => {
    const base = {
        history: [
            { authorId: "friend1", content: "hey" },
            { authorId: "me", content: "yo" },
            { authorId: "friend1", content: "how are you" }
        ],
        currentUserId: "me",
        globalInstruction: "BASE",
        friendAddon: "",
        limit: 15
    };

    it("maps my messages to assistant and theirs to user", () => {
        expect(buildContext(base).messages).toEqual([
            { role: "user", content: "hey" },
            { role: "assistant", content: "yo" },
            { role: "user", content: "how are you" }
        ]);
    });
    it("keeps only the last N messages", () => {
        expect(buildContext({ ...base, limit: 1 }).messages).toEqual([
            { role: "user", content: "how are you" }
        ]);
    });
    it("drops empty messages", () => {
        const out = buildContext({ ...base, history: [{ authorId: "friend1", content: " " }, ...base.history] });
        expect(out.messages).toHaveLength(3);
    });
    it("includes the layered system prompt", () => {
        expect(buildContext({ ...base, friendAddon: "be brief" }).system).toContain("be brief");
    });
});
