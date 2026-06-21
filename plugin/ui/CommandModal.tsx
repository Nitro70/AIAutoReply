/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Flex } from "@components/Flex";
import { Logger } from "@utils/Logger";
import { sendMessage } from "@utils/discord";
import { RenderModalProps } from "@vencord/discord-types";
import { Forms, Modal, openModal, TextArea, useState, UserStore } from "@webpack/common";

import { chat } from "../core/chat";
import { buildCommandRequest, DEFAULT_HISTORY_LIMIT } from "../core/context";
import { readChannelHistory } from "../history";
import { post } from "../request";
import { getHandledFriends, getProviderConfig, settings } from "../settings";

const logger = new Logger("AIAutoReply");

type Phase = "input" | "loading" | "draft" | "error";

function CommandDialog({ channelId, recipientId, modalProps }: { channelId: string; recipientId: string; modalProps: RenderModalProps; }) {
    const [directive, setDirective] = useState("");
    const [draft, setDraft] = useState("");
    const [phase, setPhase] = useState<Phase>("input");
    const [error, setError] = useState("");

    async function generate() {
        setPhase("loading");
        setError("");
        try {
            const config = getProviderConfig();
            if (!config.model.trim()) throw new Error("No model configured in plugin settings.");

            const friend = getHandledFriends().find(f => f.id === recipientId);
            const request = buildCommandRequest({
                history: readChannelHistory(channelId),
                currentUserId: UserStore.getCurrentUser()?.id ?? "",
                globalInstruction: settings.store.globalInstruction,
                friendAddon: friend?.addon ?? "",
                limit: DEFAULT_HISTORY_LIMIT,
                directive
            });

            const reply = await chat(request, config, post);
            setDraft(reply);
            setPhase("draft");
        } catch (e: any) {
            logger.error("Command generation failed:", e);
            setError(String(e?.message ?? e));
            setPhase("error");
        }
    }

    function sendDraft() {
        try {
            sendMessage(channelId, { content: draft });
            modalProps.onClose();
        } catch (e: any) {
            logger.error("Command send failed:", e);
            setError(String(e?.message ?? e));
            setPhase("error");
        }
    }

    const actions = phase === "draft"
        ? [
            { text: "Cancel", variant: "secondary" as const, onClick: modalProps.onClose },
            { text: "Regenerate", variant: "secondary" as const, onClick: generate },
            { text: "Send", variant: "primary" as const, onClick: sendDraft, disabled: !draft.trim() }
        ]
        : [
            { text: "Cancel", variant: "secondary" as const, onClick: modalProps.onClose },
            {
                text: phase === "loading" ? "Generating…" : "Generate",
                variant: "primary" as const,
                onClick: generate,
                disabled: !directive.trim() || phase === "loading"
            }
        ];

    return (
        <Modal
            {...modalProps}
            title="AI Command"
            subtitle="Tell the AI what to do in this conversation — it writes the message in its own voice."
            actions={actions}
            notice={phase === "error" ? { message: error, type: "critical" } : undefined}
        >
            <Flex flexDirection="column" gap={12}>
                <section>
                    <Forms.FormTitle>What should it do?</Forms.FormTitle>
                    <TextArea
                        value={directive}
                        onChange={setDirective}
                        placeholder="e.g. shift the conversation to weekend plans"
                        autosize
                    />
                </section>
                {phase === "draft" && (
                    <section>
                        <Forms.FormTitle>Draft (editable)</Forms.FormTitle>
                        <TextArea value={draft} onChange={setDraft} autosize />
                    </section>
                )}
            </Flex>
        </Modal>
    );
}

/** Open the right-click command modal for a DM. */
export function openCommandModal(channelId: string, recipientId: string) {
    openModal(modalProps => (
        <CommandDialog channelId={channelId} recipientId={recipientId} modalProps={modalProps} />
    ));
}
