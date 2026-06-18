/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PluginNative } from "@utils/types";

import { PostFn } from "./core/chat";

const Native = VencordNative.pluginHelpers.AIAutoReply as PluginNative<typeof import("./native")>;

export const post: PostFn = (url, headers, body) => Native.post(url, headers, body);
