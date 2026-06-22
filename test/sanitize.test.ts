import { describe, expect, it } from "vitest";

import { stripReasoning } from "../src/core/sanitize";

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
