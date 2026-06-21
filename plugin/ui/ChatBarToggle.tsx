/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { IconComponent } from "@utils/types";

import { DM_CHANNEL_TYPE } from "../core/guards";
import { isHandled, settings, toggleHandled } from "../settings";
import { openCommandModal } from "./CommandModal";
import "./ChatBarToggle.css";

export const AiIcon: IconComponent = ({ height = 20, width = 20, className }) => (
    <svg width={width} height={height} className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2a2 2 0 0 1 2 2v1h3a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h3V4a2 2 0 0 1 2-2Zm-3 9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM2 11a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1Zm20 0a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1Z" />
    </svg>
);

export const AiReplyToggle: ChatBarButtonFactory = ({ isMainChat, channel }) => {
    // Re-render whenever the handled list changes (toggled here or in settings).
    settings.use(["handledFriendsJson"]);

    // Per-DM, DM-only control: only show the button inside a 1-on-1 DM.
    if (!isMainChat || channel?.type !== DM_CHANNEL_TYPE) return null;

    const recipientId = channel.getRecipientId?.() ?? channel.recipients?.[0];
    if (!recipientId) return null;

    const enabled = isHandled(recipientId);

    return (
        <ChatBarButton
            tooltip={enabled ? "AI Auto-Reply: ON (right-click to command it)" : "AI Auto-Reply: OFF for this DM (click to enable)"}
            onClick={() => toggleHandled(recipientId)}
            onContextMenu={e => {
                e.preventDefault();
                if (enabled) openCommandModal(channel.id, recipientId);
            }}
        >
            <AiIcon className={enabled ? undefined : "vc-aiautoreply-off"} />
        </ChatBarButton>
    );
};
