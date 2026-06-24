/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

const DISCORD_EPOCH = 1420070400000;

/**
 * Build a Discord snowflake whose time component is `nowMs`. Messages created at or
 * after `nowMs` will have a snowflake id strictly greater than this, so it can be used
 * as a "forget everything before now" cutoff. Times before the Discord epoch clamp to 0.
 */
export function discordEpochSnowflake(nowMs: number): string {
    const ms = Math.max(0, Math.floor(nowMs) - DISCORD_EPOCH);
    return (BigInt(ms) << 22n).toString();
}

/**
 * Keep only items whose snowflake id is strictly greater than `cutoffId` (i.e. created
 * after the cutoff). No cutoff → all items kept. An unparseable cutoff keeps all items;
 * an item with an unparseable id is kept (fail-open, never silently drop real messages).
 */
export function dropBeforeCutoff<T extends { id: string }>(items: T[], cutoffId?: string): T[] {
    if (!cutoffId) return items;
    let cutoff: bigint;
    try {
        cutoff = BigInt(cutoffId);
    } catch {
        return items;
    }
    return items.filter(m => {
        try {
            return BigInt(m.id) > cutoff;
        } catch {
            return true;
        }
    });
}
