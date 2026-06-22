import { describe, expect, it } from "vitest";

import { discordEpochSnowflake, dropBeforeCutoff } from "../src/core/cutoff";

const DISCORD_EPOCH = 1420070400000;

describe("discordEpochSnowflake", () => {
    it("encodes a timestamp as a Discord snowflake (time bits shifted left 22)", () => {
        expect(discordEpochSnowflake(DISCORD_EPOCH + 1000)).toBe((1000n << 22n).toString());
    });
    it("a later time yields a strictly larger snowflake", () => {
        const a = BigInt(discordEpochSnowflake(DISCORD_EPOCH + 1000));
        const b = BigInt(discordEpochSnowflake(DISCORD_EPOCH + 2000));
        expect(b > a).toBe(true);
    });
    it("clamps times before the Discord epoch to 0", () => {
        expect(discordEpochSnowflake(0)).toBe("0");
    });
});

describe("dropBeforeCutoff", () => {
    const items = [{ id: "100" }, { id: "200" }, { id: "300" }];
    it("keeps everything when there is no cutoff", () => {
        expect(dropBeforeCutoff(items, undefined)).toEqual(items);
    });
    it("keeps only items strictly newer than the cutoff", () => {
        expect(dropBeforeCutoff(items, "150")).toEqual([{ id: "200" }, { id: "300" }]);
    });
    it("excludes an item whose id equals the cutoff", () => {
        expect(dropBeforeCutoff(items, "200")).toEqual([{ id: "300" }]);
    });
    it("returns all items when the cutoff is unparseable", () => {
        expect(dropBeforeCutoff(items, "notanumber")).toEqual(items);
    });
    it("keeps items whose own id is unparseable rather than dropping them", () => {
        const mixed = [{ id: "abc" }, { id: "500" }];
        expect(dropBeforeCutoff(mixed, "100")).toEqual(mixed);
    });
});
