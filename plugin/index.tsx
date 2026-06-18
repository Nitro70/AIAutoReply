/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import definePlugin from "@utils/types";

import { handleMessageCreate } from "./handler";
import { settings } from "./settings";
import { AiIcon, AiReplyToggle } from "./ui/ChatBarToggle";

export default definePlugin({
    name: "AIAutoReply",
    description: "Auto-replies to DMs from selected friends using a local or cloud AI model.",
    authors: [{ name: "Nitro700", id: 0n }],
    settings,

    flux: {
        MESSAGE_CREATE: handleMessageCreate
    },

    chatBarButton: {
        icon: AiIcon,
        render: AiReplyToggle
    }
});
