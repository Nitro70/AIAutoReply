# AIAutoReply — Vencord Plugin Design Spec

**Date:** 2026-06-17
**Status:** Approved (pending written-spec review)
**Author:** brainstorm session

## Summary

A Vencord plugin that auto-replies to direct messages from a user-selected
list of Discord friends using an AI model (cloud or local). When enabled, an
incoming DM from a "handled" friend is sent to the configured AI provider
along with recent conversation context and a layered system prompt; the AI's
reply is sent back into the DM automatically.

## Goals

- Let the user pick specific friends whose DMs get AI auto-replies.
- Support both cloud (OpenAI-compatible, Anthropic/Claude) and local/no-key
  (Ollama, LM Studio, OpenRouter, etc. via the OpenAI-compatible slot) models.
- Provide a layered persona/context system: a global base instruction that
  always applies, plus an optional per-friend add-on instruction.
- Provide a quick master on/off toggle from the chat input toolbar.

## Non-Goals (YAGNI)

- No draft/approve flow — sends are fully automatic when enabled. (User chose
  full-auto.)
- No typing indicator, no humanized send delay, no burst debounce. Replies are
  sent instantly. (User chose instant/raw.)
- No group DMs, no server channels, no @mention handling. **DMs only.**
- No streaming UI, no message editing, no multi-turn tool use, no attachments
  /image understanding in v1.

## Important Context / Risk

Automating replies on a normal user account violates Discord's Terms of
Service ("self-bot" automation) and can result in account action if detected.
The user has been informed and accepts this. The DMs-only + per-friend scope
keeps the footprint small, but this risk is inherent to the feature.

## User Decisions (from brainstorm)

| # | Question | Decision |
|---|----------|----------|
| 1 | Send behavior | **A** — fully automatic auto-send |
| 2 | AI providers | **A** — OpenAI-compatible + Anthropic/Claude |
| 3 | Context/persona scope | **C** — layered: global base + per-friend add-on |
| 4 | Trigger scope | **A** — DMs only |
| 5 | Humanization/timing | **B** — instant, no typing indicator, no delay |
| UI | Controls | Searchable friend picker in settings + Silent-Typing-style chat-bar toggle |

## Architecture

The plugin is a standard Vencord userplugin (`src/userplugins/aiAutoReply/`),
compiled into the Vencord bundle. It is organized into focused modules so each
piece can be understood and changed in isolation.

```
src/userplugins/aiAutoReply/
  index.tsx          # plugin definition: settings, flux handler, chat-bar button wiring
  ai/
    client.ts        # provider-agnostic chat() entrypoint -> returns reply text
    openai.ts        # OpenAI-compatible POST /chat/completions
    anthropic.ts     # Anthropic POST /v1/messages
  core/
    handler.ts       # MESSAGE_CREATE guard chain + orchestration
    context.ts       # builds {systemPrompt, messages[]} from stores + settings
  ui/
    FriendManager.tsx# searchable friend list settings component (add/remove + per-friend add-on)
    ChatBarToggle.tsx# chat-bar button component
  settings.ts        # definePluginSettings schema + handled-friends persistence
  types.ts           # shared types (HandledFriend, ProviderConfig, etc.)
```

### Components & Responsibilities

**Message listener (`core/handler.ts`)**
- Subscribes to the `MESSAGE_CREATE` flux event via the plugin's `flux` map.
- Guard chain (all must pass, in cheap-to-expensive order):
  1. Master toggle (`settings.store.enabled`) is ON.
  2. Message is not from the current user (`message.author.id !== UserStore.getCurrentUser().id`).
  3. Message author is not a bot, and message has text content.
  4. Channel is a DM (`ChannelStore.getChannel(channelId).type === 1`).
  5. Author is in the handled-friends list.
  6. No reply already in-flight for this channel (re-entrancy guard).
- On pass: mark channel in-flight → call context builder → call AI client →
  send reply → clear in-flight. Errors are caught and swallowed (logged via
  Vencord logger), in-flight always cleared in `finally`.

**Context builder (`core/context.ts`)**
- Pulls the last N messages (default 15, constant) from
  `MessageStore.getMessages(channelId)`, oldest→newest, mapping each to
  `{ role: author===me ? "assistant" : "user", content }`.
- Builds the system prompt: `globalBaseInstruction` + (if present) a separator
  + the handled friend's `addonInstruction`.
- Returns `{ system, messages }` for the AI client.

**AI client (`ai/client.ts` + `ai/openai.ts` + `ai/anthropic.ts`)**
- `chat({ system, messages, signal })` dispatches on `settings.store.provider`.
- **OpenAI-compatible:** `POST {baseUrl}/chat/completions` with
  `Authorization: Bearer {apiKey}` (omitted/blank allowed for local servers),
  body `{ model, messages: [{role:"system",...}, ...messages] }`. Reads
  `choices[0].message.content`.
- **Anthropic:** `POST {baseUrl||https://api.anthropic.com}/v1/messages` with
  headers `x-api-key`, `anthropic-version: 2023-06-01`, body
  `{ model, max_tokens, system, messages }`. Reads `content[0].text`.
- Returns trimmed reply string, or throws on non-2xx / empty.

**Sender**
- Uses Vencord's `sendMessage(channelId, { content })` from `@utils/discord`.
- Skips sending if the reply is empty after trim.

**Settings panel (`settings.ts` + `ui/FriendManager.tsx`)**
- `definePluginSettings` fields:
  - `enabled` (boolean, hidden-ish master toggle, mirrored by chat-bar button)
  - `provider` (select: `"openai"` | `"anthropic"`)
  - `baseUrl` (string)
  - `model` (string)
  - `apiKey` (string, password-style)
  - `maxTokens` (number, default 512)
  - `globalInstruction` (long text; default = "You are replying on my behalf
    in a Discord DM. Reply naturally to any message as if you were me.")
  - `handledFriends` (custom component → JSON-persisted list of
    `{ id, addon }`)
- `FriendManager.tsx`: searchable list sourced from
  `RelationshipStore.getFriendIDs()` + `UserStore.getUser(id)`; search filters
  by username/global name; clicking a result adds them; each added friend row
  shows an editable per-friend add-on textbox and a remove button.

**Chat-bar toggle (`ui/ChatBarToggle.tsx`)**
- Registered via `addChatBarButton` (the `@api/ChatButtons` API).
- Renders a `ChatBarButton` whose tooltip/icon reflects `settings.store.enabled`
  and toggles it on click. State persists through plugin settings.

### Data Flow

```
friend DMs you
  -> FluxDispatcher MESSAGE_CREATE
  -> handler guard chain (toggle, not-me, not-bot, is-DM, is-handled, not-in-flight)
  -> context.build() : last 15 msgs + layered system prompt
  -> client.chat()   : OpenAI-compatible OR Anthropic HTTP call
  -> sendMessage(channelId, reply)
  -> clear in-flight
```

### Error Handling

- Any provider/network error: caught in handler, logged via `new Logger("AIAutoReply")`,
  no reply sent, in-flight cleared. Never throws into Discord's dispatcher.
- Empty/blank AI output: no message sent.
- Missing config (no model/baseUrl): handler logs once and no-ops.
- Re-entrancy: a `Set<channelId>` in-flight guard prevents overlapping replies
  and self-trigger loops (our own sent message re-enters MESSAGE_CREATE but is
  filtered by the not-me guard anyway).

### Testing Strategy

Vencord plugins run inside Discord and are hard to unit-test in isolation, so
testing is split:

- **Pure logic, unit-testable in isolation** (extract to plain functions with
  no Vencord imports where possible):
  - `context.build()` mapping (messages → roles, prompt layering) — given a
    fake message array + settings, assert the produced `{system, messages}`.
  - provider request-body builders (`buildOpenAIBody`, `buildAnthropicBody`) —
    assert correct shape/headers for each provider.
  - guard predicate (`shouldHandle(message, settings, currentUserId)`) — table
    of cases (self, bot, non-DM, unhandled friend, happy path).
- **Manual integration test** (documented in plan): build + inject, configure a
  local Ollama or a throwaway key, DM yourself from a second account / ask a
  friend, confirm a reply is generated and sent, toggle off, confirm silence.

The pure functions are designed to take their inputs as plain arguments (no
direct store access inside them) precisely so they can be tested without a
running Discord.

## Build & Install

Prerequisites: **Node** (v22.14.0 present ✓), **pnpm** (missing — install via
`corepack enable pnpm` or `npm i -g pnpm`), **git**.

1. Clone Vencord: `git clone https://github.com/Vendicated/Vencord D:\tools\repos\Vencord`
2. `cd Vencord && pnpm i`
3. Place plugin at `src/userplugins/aiAutoReply/` (developed in this project,
   copied/symlinked in).
4. `pnpm build`
5. `pnpm inject` → select the Discord/Vesktop install to patch (keeps existing
   Vencord settings).
6. Fully restart Discord. Enable the plugin in Vencord settings, configure
   provider + friends, use the chat-bar toggle.

Iteration after first setup: `pnpm build` + reload Discord (Ctrl+R).

## Open Questions / Assumptions

- Assumes the user's Vencord/Discord is the standard desktop build that
  supports custom plugins (userplugins require self-built Vencord — confirmed
  acceptable).
- Default context window fixed at 15 messages and `max_tokens` at 512 as
  sensible constants (not user-tunable in v1 per YAGNI; trivial to expose later).
- Provider list fixed to the two chosen types; "local/no-key" is served through
  the OpenAI-compatible slot with a blank API key.
