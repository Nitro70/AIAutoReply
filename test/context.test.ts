import { describe, expect, it } from "vitest";

import { buildCommandRequest, buildContext, buildSystemPrompt, lengthInstruction } from "../src/core/context";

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
    it("counts the limit against non-empty messages, not raw history positions", () => {
        // handler.ts builds history from MessageStore, which contains empty messages
        // (embeds/attachments). The empty one must be dropped before the limit applies,
        // so both real messages survive a limit of 2.
        const out = buildContext({
            ...base,
            limit: 2,
            history: [
                { authorId: "friend1", content: "first" },
                { authorId: "friend1", content: "   " },
                { authorId: "me", content: "second" }
            ]
        });
        expect(out.messages).toEqual([
            { role: "user", content: "first" },
            { role: "assistant", content: "second" }
        ]);
    });
    it("includes the layered system prompt", () => {
        expect(buildContext({ ...base, friendAddon: "be brief" }).system).toContain("be brief");
    });
    it("instructs the model not to wrap replies in quotation marks", () => {
        expect(buildContext(base).system.toLowerCase()).toContain("quotation marks");
    });
    it("appends a brevity instruction when replyLength is short", () => {
        expect(buildContext({ ...base, replyLength: "short" }).system.toLowerCase()).toContain("brief");
    });
    it("adds no length instruction when replyLength is none or unset", () => {
        expect(buildContext({ ...base, replyLength: "none" }).system.toLowerCase()).not.toContain("brief");
        expect(buildContext(base).system.toLowerCase()).not.toContain("brief");
    });
    it("merges consecutive same-role messages so the list alternates", () => {
        // Several providers (e.g. Groq) reject 2+ consecutive same-role messages.
        const out = buildContext({
            ...base,
            history: [
                { authorId: "friend1", content: "hey" },
                { authorId: "me", content: "one" },
                { authorId: "me", content: "two" },
                { authorId: "me", content: "three" }
            ]
        });
        expect(out.messages).toEqual([
            { role: "user", content: "hey" },
            { role: "assistant", content: "one\ntwo\nthree" }
        ]);
    });
    it("merges a trailing run so it ends with a single turn", () => {
        const out = buildContext({
            ...base,
            history: [
                { authorId: "me", content: "a" },
                { authorId: "friend1", content: "b" },
                { authorId: "friend1", content: "c" }
            ]
        });
        expect(out.messages).toEqual([
            { role: "assistant", content: "a" },
            { role: "user", content: "b\nc" }
        ]);
    });
});

describe("lengthInstruction", () => {
    it("returns a brevity rule for short", () => {
        expect(lengthInstruction("short").toLowerCase()).toContain("brief");
    });
    it("returns a single-sentence rule for one", () => {
        expect(lengthInstruction("one").toLowerCase()).toContain("one short sentence");
    });
    it("returns nothing for none or unset", () => {
        expect(lengthInstruction("none")).toBe("");
        expect(lengthInstruction(undefined)).toBe("");
    });
});

describe("buildCommandRequest", () => {
    const args = {
        history: [
            { authorId: "friend1", content: "hey" },
            { authorId: "me", content: "yo" }
        ],
        currentUserId: "me",
        globalInstruction: "BASE",
        friendAddon: "be brief",
        limit: 15,
        directive: "shift the convo to weekend plans"
    };

    it("keeps exactly the messages buildContext would produce", () => {
        expect(buildCommandRequest(args).messages).toEqual(buildContext(args).messages);
    });
    it("includes persona, the directive framing, and the directive text in the system prompt", () => {
        const sys = buildCommandRequest(args).system;
        expect(sys).toContain("BASE");
        expect(sys).toContain("be brief");
        expect(sys).toContain("shift the convo to weekend plans");
        expect(sys).toMatch(/directive/i);
    });
    it("trims the directive", () => {
        const sys = buildCommandRequest({ ...args, directive: "  hi  " }).system;
        // Assert the exact appended directive is trimmed, independent of the framing wording.
        expect(sys.slice(sys.lastIndexOf("Directive: ") + "Directive: ".length)).toBe("hi");
    });
    it("falls back to a directive user turn when there is no history", () => {
        // "Ignore conversation" passes empty history; the API still needs a user turn.
        expect(buildCommandRequest({ ...args, history: [] }).messages).toEqual([
            { role: "user", content: "shift the convo to weekend plans" }
        ]);
    });
});
