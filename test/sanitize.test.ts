import { describe, expect, it } from "vitest";

import { stripReasoning, stripWrappingQuotes } from "../src/core/sanitize";

describe("stripReasoning", () => {
    it("removes a complete <think>...</think> block", () => {
        expect(stripReasoning("<think>reasoning here</think>\n\nyo, what's up?")).toBe("yo, what's up?");
    });
    it("handles a dangling </think> with no opening tag (truncated/streamed)", () => {
        expect(stripReasoning(", what's up?\n</think>\n\nyo, what's crackin'?")).toBe("yo, what's crackin'?");
    });
    it("removes a multiline think block", () => {
        expect(stripReasoning("<think>\nline1\nline2\n</think>\nanswer")).toBe("answer");
    });
    it("supports <thinking> tags too", () => {
        expect(stripReasoning("<thinking>x</thinking> hello")).toBe("hello");
    });
    it("drops a lone unclosed <think> (model cut off mid-thought)", () => {
        expect(stripReasoning("<think>still thinking")).toBe("");
    });
    it("leaves normal text untouched", () => {
        expect(stripReasoning("just a normal reply")).toBe("just a normal reply");
    });
    it("handles multiple think blocks", () => {
        expect(stripReasoning("<think>a</think>hi<think>b</think> there")).toBe("hi there");
    });
});

describe("stripWrappingQuotes", () => {
    it("removes straight double quotes wrapping the whole message", () => {
        expect(stripWrappingQuotes("\"yo, what's crackin?\"")).toBe("yo, what's crackin?");
    });
    it("removes smart double quotes", () => {
        expect(stripWrappingQuotes("“hello there”")).toBe("hello there");
    });
    it("leaves a message with internal quotes alone", () => {
        expect(stripWrappingQuotes("\"hi\" and \"bye\"")).toBe("\"hi\" and \"bye\"");
    });
    it("does not strip apostrophes or contractions", () => {
        expect(stripWrappingQuotes("I'm fine")).toBe("I'm fine");
    });
    it("leaves an unquoted message unchanged", () => {
        expect(stripWrappingQuotes("just text")).toBe("just text");
    });
    it("trims surrounding whitespace then strips the quotes", () => {
        expect(stripWrappingQuotes("  \"wrapped\"  ")).toBe("wrapped");
    });
    it("strips quotes even when emojis/text follow the closing quote", () => {
        expect(stripWrappingQuotes("\"hello there.\" 🎮💥")).toBe("hello there. 🎮💥");
    });
    it("strips a quoted message that has apostrophes inside (real example)", () => {
        expect(stripWrappingQuotes("\"You're welcome.\" 🎮")).toBe("You're welcome. 🎮");
    });
    it("strips smart quotes with trailing emojis", () => {
        expect(stripWrappingQuotes("“nice one” ✨")).toBe("nice one ✨");
    });
    it("leaves a quote that doesn't open the message alone", () => {
        expect(stripWrappingQuotes("he said \"hi\"")).toBe("he said \"hi\"");
    });
});
