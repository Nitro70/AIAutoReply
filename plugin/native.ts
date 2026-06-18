/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import type { IpcMainInvokeEvent } from "electron";

/** POST from the main process so we bypass the renderer's CORS restrictions. */
export async function post(_: IpcMainInvokeEvent, url: string, headers: Record<string, string>, body: string) {
    try {
        const res = await fetch(url, { method: "POST", headers, body });
        const text = await res.text();
        return { ok: res.ok, status: res.status, text };
    } catch (e: any) {
        return { ok: false, status: 0, text: String(e?.message ?? e) };
    }
}
