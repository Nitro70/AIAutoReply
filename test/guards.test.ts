import { describe, expect, it } from "vitest";

import { GuardContext, shouldHandle } from "../src/core/guards";
import { RawMessage } from "../src/core/types";

function msg(over: Partial<RawMessage> = {}): RawMessage {
    return { authorId: "friend1", isBot: false, content: "hi", channelType: 1, ...over };
}
function ctx(over: Partial<GuardContext> = {}): GuardContext {
    return {
        currentUserId: "me",
        handledIds: new Set(["friend1"]),
        inFlight: new Set<string>(),
        channelId: "dm1",
        conversationKey: "friend1",
        allowGroupDms: false,
        ...over
    };
}

describe("shouldHandle", () => {
    it("accepts a handled friend's DM", () => {
        expect(shouldHandle(msg(), ctx())).toBe(true);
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
    it("rejects server (non-DM, non-group-DM) channels", () => {
        expect(shouldHandle(msg({ channelType: 0 }), ctx())).toBe(false);
    });
    it("rejects conversations not in the handled list", () => {
        expect(shouldHandle(msg(), ctx({ conversationKey: "stranger" }))).toBe(false);
    });
    it("rejects when a reply is already in flight for the channel", () => {
        expect(shouldHandle(msg(), ctx({ inFlight: new Set(["dm1"]) }))).toBe(false);
    });

    describe("group DMs (type 3)", () => {
        // Group DMs are keyed by channel id, so conversationKey = the group channel.
        it("rejects a group DM when allowGroupDms is off, even if handled", () => {
            expect(shouldHandle(
                msg({ channelType: 3, authorId: "member2" }),
                ctx({ conversationKey: "group1", handledIds: new Set(["group1"]), allowGroupDms: false })
            )).toBe(false);
        });
        it("accepts a handled group DM when allowGroupDms is on", () => {
            expect(shouldHandle(
                msg({ channelType: 3, authorId: "member2" }),
                ctx({ conversationKey: "group1", handledIds: new Set(["group1"]), allowGroupDms: true })
            )).toBe(true);
        });
        it("rejects a group DM that isn't in the handled list even when allowed", () => {
            expect(shouldHandle(
                msg({ channelType: 3, authorId: "member2" }),
                ctx({ conversationKey: "group1", handledIds: new Set<string>(), allowGroupDms: true })
            )).toBe(false);
        });
    });
});
