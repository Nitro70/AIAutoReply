import { describe, expect, it } from "vitest";

import { GuardContext, shouldHandle } from "../src/core/guards";
import { RawMessage } from "../src/core/types";

function msg(over: Partial<RawMessage> = {}): RawMessage {
    return { authorId: "friend1", isBot: false, content: "hi", channelType: 1, ...over };
}
function ctx(over: Partial<GuardContext> = {}): GuardContext {
    return {
        enabled: true,
        currentUserId: "me",
        handledIds: new Set(["friend1"]),
        inFlight: new Set<string>(),
        channelId: "dm1",
        ...over
    };
}

describe("shouldHandle", () => {
    it("accepts a handled friend's DM", () => {
        expect(shouldHandle(msg(), ctx())).toBe(true);
    });
    it("rejects when disabled", () => {
        expect(shouldHandle(msg(), ctx({ enabled: false }))).toBe(false);
    });
    it("rejects my own messages", () => {
        expect(shouldHandle(msg({ authorId: "me" }), ctx())).toBe(false);
    });
    it("rejects bots", () => {
        expect(shouldHandle(msg({ isBot: true }), ctx())).toBe(false);
    });
    it("rejects empty/whitespace content", () => {
        expect(shouldHandle(msg({ content: "   " }), ctx())).toBe(false);
    });
    it("rejects non-DM channels", () => {
        expect(shouldHandle(msg({ channelType: 0 }), ctx())).toBe(false);
    });
    it("rejects authors not in the handled list", () => {
        expect(shouldHandle(msg({ authorId: "stranger" }), ctx())).toBe(false);
    });
    it("rejects when a reply is already in flight for the channel", () => {
        expect(shouldHandle(msg(), ctx({ inFlight: new Set(["dm1"]) }))).toBe(false);
    });
});
