# AIAutoReply Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A Vencord plugin that auto-replies to DMs from a user-selected list of friends using a local or cloud AI model (OpenAI-compatible or Anthropic), with a layered persona system, a searchable friend picker in settings, and a chat-bar on/off toggle.

**Architecture:** Pure, Vencord-free TypeScript modules (`src/core/`) hold all testable logic — message guards, context building, provider request/response shaping, and provider dispatch — and are unit-tested with vitest in this standalone repo. Thin Discord-coupled glue (`plugin/`) wires those modules to Vencord's flux dispatcher, settings, native HTTP, and React UI. A `sync` script copies everything into `Vencord/src/userplugins/aiAutoReply/`, where Vencord compiles it. AI HTTP calls run in Electron's main process via a `native.ts` module to avoid browser CORS.

**Tech Stack:** TypeScript, Vencord plugin API (`definePlugin`, `definePluginSettings`, `@api/ChatButtons`, flux handlers, `@webpack/common` stores), React (Vencord's bundled copy), vitest (dev-repo unit tests), pnpm (Vencord build), Node/Electron `fetch` (native module).

---

## File Structure

**Dev repo — `D:\tools\repos\AIAutoReply\` (canonical source + tests):**

```
package.json                 # vitest + sync scripts
tsconfig.json                # typecheck src/ + test/ only
vitest.config.ts
scripts/sync.mjs             # copy src/core + plugin -> Vencord userplugin dir
src/core/                    # PURE, Vencord-free, unit-tested
  types.ts                   # shared types
  guards.ts                  # shouldHandle() decision predicate
  context.ts                 # buildContext()/buildSystemPrompt()
  openai.ts                  # OpenAI-compatible body/headers/url/parse
  anthropic.ts               # Anthropic body/headers/url/parse
  chat.ts                    # provider dispatch (transport injected)
plugin/                      # Vencord glue (compiled only inside Vencord)
  index.tsx                  # definePlugin: settings + flux + chatBarButton
  settings.ts                # definePluginSettings + friend list get/set
  native.ts                  # main-process HTTP POST (CORS bypass)
  request.ts                 # renderer bridge to native.post (PostFn)
  handler.ts                 # MESSAGE_CREATE orchestration
  ui/ChatBarToggle.tsx       # chat-bar toggle button + icon
  ui/FriendManager.tsx       # searchable friend picker settings component
test/                        # vitest specs, import from ../src/core
  guards.test.ts
  context.test.ts
  openai.test.ts
  anthropic.test.ts
  chat.test.ts
```

**Sync target — `D:\tools\repos\Vencord\src\userplugins\aiAutoReply\`:**

```
core/{types,guards,context,openai,anthropic,chat}.ts   # from src/core/
index.tsx settings.ts native.ts request.ts handler.ts   # from plugin/
ui/{ChatBarToggle,FriendManager}.tsx                     # from plugin/ui/
```

> **Note on import paths:** glue files import the pure modules with the **post-sync** path (`./core/...` from top-level files, `../core/...` from `ui/`). They are never compiled in the dev repo — only Vencord compiles them after `sync`, where those paths resolve. The dev repo's `tsc`/vitest only touch `src/` and `test/`.

---

## Task 0: Toolchain + dev-repo scaffold

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `scripts/sync.mjs`
- Modify: none

- [ ] **Step 1: Enable pnpm (needed later for the Vencord build)**

Run:
```bash
corepack enable pnpm
pnpm -v
```
Expected: prints a version (e.g. `10.x` or `9.x`). If `corepack` is missing, run `npm i -g pnpm` instead.

- [ ] **Step 2: Create `package.json`**

```json
{
  "name": "aiautoreply-core",
  "version": "0.1.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "vitest run",
    "test:watch": "vitest",
    "sync": "node scripts/sync.mjs"
  },
  "devDependencies": {
    "typescript": "^5.6.0",
    "vitest": "^2.1.8"
  }
}
```

- [ ] **Step 3: Create `tsconfig.json`**

```json
{
  "compilerOptions": {
    "target": "ES2022",
    "module": "ESNext",
    "moduleResolution": "Bundler",
    "strict": true,
    "esModuleInterop": true,
    "skipLibCheck": true,
    "noEmit": true,
    "types": ["vitest/globals"]
  },
  "include": ["src", "test"]
}
```

- [ ] **Step 4: Create `vitest.config.ts`**

```ts
import { defineConfig } from "vitest/config";

export default defineConfig({
    test: {
        globals: true,
        include: ["test/**/*.test.ts"]
    }
});
```

- [ ] **Step 5: Create `scripts/sync.mjs`**

```js
import { cpSync, mkdirSync, rmSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = dirname(dirname(fileURLToPath(import.meta.url)));
const dest =
    process.env.VENCORD_USERPLUGIN ??
    join(root, "..", "Vencord", "src", "userplugins", "aiAutoReply");

rmSync(dest, { recursive: true, force: true });
mkdirSync(join(dest, "core"), { recursive: true });
cpSync(join(root, "src", "core"), join(dest, "core"), { recursive: true });
cpSync(join(root, "plugin"), dest, { recursive: true });

console.log("Synced AIAutoReply ->", dest);
```

- [ ] **Step 6: Install dev deps**

Run: `pnpm install`
Expected: installs `typescript` and `vitest` with no errors.

- [ ] **Step 7: Verify the test runner works with no tests yet**

Run: `pnpm vitest run --passWithNoTests`
Expected: exits 0, "No test files found" (acceptable — tests come next).

- [ ] **Step 8: Commit**

```bash
git add package.json tsconfig.json vitest.config.ts scripts/sync.mjs
git commit -m "chore: scaffold AIAutoReply dev repo (vitest + sync script)"
```

---

## Task 1: Shared types

**Files:**
- Create: `src/core/types.ts`

- [ ] **Step 1: Write `src/core/types.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

export type ProviderType = "openai" | "anthropic";

/** One entry in the user's handled-friends list. */
export interface HandledFriend {
    id: string;
    /** Optional per-friend instruction stacked on top of the global base. */
    addon: string;
}

/** A chat turn sent to the AI. */
export interface ChatMessage {
    role: "user" | "assistant";
    content: string;
}

/** A fully-built request for a provider. */
export interface AiRequest {
    system: string;
    messages: ChatMessage[];
}

/** Minimal fields read off a raw gateway MESSAGE_CREATE payload. */
export interface RawMessage {
    authorId: string;
    isBot: boolean;
    content: string;
    channelType: number;
}

/** Provider connection settings. */
export interface ProviderConfig {
    provider: ProviderType;
    baseUrl: string;
    model: string;
    apiKey: string;
    maxTokens: number;
}
```

- [ ] **Step 2: Commit**

```bash
git add src/core/types.ts
git commit -m "feat: shared types for AIAutoReply core"
```

---

## Task 2: Guard predicate (TDD)

**Files:**
- Create: `src/core/guards.ts`
- Test: `test/guards.test.ts`

- [ ] **Step 1: Write the failing test — `test/guards.test.ts`**

```ts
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
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run test/guards.test.ts`
Expected: FAIL — cannot resolve `../src/core/guards`.

- [ ] **Step 3: Write `src/core/guards.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { RawMessage } from "./types";

/** Discord channel type for 1-on-1 DMs. */
export const DM_CHANNEL_TYPE = 1;

export interface GuardContext {
    enabled: boolean;
    currentUserId: string;
    handledIds: Set<string>;
    inFlight: Set<string>;
    channelId: string;
}

/** Pure decision: should this incoming message trigger an AI auto-reply? */
export function shouldHandle(msg: RawMessage, ctx: GuardContext): boolean {
    if (!ctx.enabled) return false;
    if (!msg.content || !msg.content.trim()) return false;
    if (msg.isBot) return false;
    if (msg.authorId === ctx.currentUserId) return false;
    if (msg.channelType !== DM_CHANNEL_TYPE) return false;
    if (!ctx.handledIds.has(msg.authorId)) return false;
    if (ctx.inFlight.has(ctx.channelId)) return false;
    return true;
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run test/guards.test.ts`
Expected: PASS (8 passed).

- [ ] **Step 5: Commit**

```bash
git add src/core/guards.ts test/guards.test.ts
git commit -m "feat: message guard predicate with tests"
```

---

## Task 3: Context builder (TDD)

**Files:**
- Create: `src/core/context.ts`
- Test: `test/context.test.ts`

- [ ] **Step 1: Write the failing test — `test/context.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { buildContext, buildSystemPrompt } from "../src/core/context";

describe("buildSystemPrompt", () => {
    it("returns just the base when there is no addon", () => {
        expect(buildSystemPrompt("BASE", "")).toBe("BASE");
        expect(buildSystemPrompt("BASE", "   ")).toBe("BASE");
    });
    it("appends the addon after the base", () => {
        const out = buildSystemPrompt("BASE", "be a pirate");
        expect(out).toContain("BASE");
        expect(out).toContain("be a pirate");
        expect(out.indexOf("BASE")).toBeLessThan(out.indexOf("be a pirate"));
    });
});

describe("buildContext", () => {
    const base = {
        history: [
            { authorId: "friend1", content: "hey" },
            { authorId: "me", content: "yo" },
            { authorId: "friend1", content: "how are you" }
        ],
        currentUserId: "me",
        globalInstruction: "BASE",
        friendAddon: "",
        limit: 15
    };

    it("maps my messages to assistant and theirs to user", () => {
        expect(buildContext(base).messages).toEqual([
            { role: "user", content: "hey" },
            { role: "assistant", content: "yo" },
            { role: "user", content: "how are you" }
        ]);
    });
    it("keeps only the last N messages", () => {
        expect(buildContext({ ...base, limit: 1 }).messages).toEqual([
            { role: "user", content: "how are you" }
        ]);
    });
    it("drops empty messages", () => {
        const out = buildContext({ ...base, history: [{ authorId: "friend1", content: " " }, ...base.history] });
        expect(out.messages).toHaveLength(3);
    });
    it("includes the layered system prompt", () => {
        expect(buildContext({ ...base, friendAddon: "be brief" }).system).toContain("be brief");
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run test/context.test.ts`
Expected: FAIL — cannot resolve `../src/core/context`.

- [ ] **Step 3: Write `src/core/context.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ChatMessage } from "./types";

export interface RawHistoryMessage {
    authorId: string;
    content: string;
}

export interface BuildContextArgs {
    /** Oldest -> newest. */
    history: RawHistoryMessage[];
    currentUserId: string;
    globalInstruction: string;
    friendAddon: string;
    limit: number;
}

/** Global base instruction, optionally stacked with a per-friend add-on. */
export function buildSystemPrompt(globalInstruction: string, friendAddon: string): string {
    const base = (globalInstruction ?? "").trim();
    const addon = (friendAddon ?? "").trim();
    if (!addon) return base;
    return `${base}\n\n--- Additional instructions for this person ---\n${addon}`;
}

/** Build the {system, messages} request body inputs from raw history. */
export function buildContext(args: BuildContextArgs): AiRequest {
    const { history, currentUserId, globalInstruction, friendAddon, limit } = args;

    const messages: ChatMessage[] = history
        .filter(m => m.content && m.content.trim())
        .slice(-limit)
        .map(m => ({
            role: m.authorId === currentUserId ? "assistant" : "user",
            content: m.content
        }));

    return {
        system: buildSystemPrompt(globalInstruction, friendAddon),
        messages
    };
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run test/context.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/context.ts test/context.test.ts
git commit -m "feat: context builder with layered system prompt and tests"
```

---

## Task 4: OpenAI-compatible provider (TDD)

**Files:**
- Create: `src/core/openai.ts`
- Test: `test/openai.test.ts`

- [ ] **Step 1: Write the failing test — `test/openai.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { buildOpenAIBody, buildOpenAIHeaders, openAIUrl, parseOpenAIResponse } from "../src/core/openai";
import { AiRequest, ProviderConfig } from "../src/core/types";

const config: ProviderConfig = {
    provider: "openai",
    baseUrl: "https://api.openai.com/v1/",
    model: "gpt-4o-mini",
    apiKey: "sk-test",
    maxTokens: 256
};
const req: AiRequest = { system: "SYS", messages: [{ role: "user", content: "hi" }] };

describe("openai", () => {
    it("builds a body with the system message prepended", () => {
        expect(buildOpenAIBody(req, config)).toEqual({
            model: "gpt-4o-mini",
            max_tokens: 256,
            messages: [
                { role: "system", content: "SYS" },
                { role: "user", content: "hi" }
            ]
        });
    });
    it("adds a bearer header when a key is set", () => {
        expect(buildOpenAIHeaders(config).Authorization).toBe("Bearer sk-test");
    });
    it("omits the bearer header for local/no-key servers", () => {
        expect(buildOpenAIHeaders({ ...config, apiKey: "" }).Authorization).toBeUndefined();
    });
    it("builds the completions url without a double slash", () => {
        expect(openAIUrl(config)).toBe("https://api.openai.com/v1/chat/completions");
    });
    it("parses the assistant content (trimmed)", () => {
        expect(parseOpenAIResponse({ choices: [{ message: { content: " hello " } }] })).toBe("hello");
    });
    it("throws on a malformed response", () => {
        expect(() => parseOpenAIResponse({})).toThrow();
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run test/openai.test.ts`
Expected: FAIL — cannot resolve `../src/core/openai`.

- [ ] **Step 3: Write `src/core/openai.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ProviderConfig } from "./types";

export function buildOpenAIBody(req: AiRequest, config: ProviderConfig) {
    return {
        model: config.model,
        max_tokens: config.maxTokens,
        messages: [{ role: "system", content: req.system }, ...req.messages]
    };
}

export function buildOpenAIHeaders(config: ProviderConfig): Record<string, string> {
    const headers: Record<string, string> = { "Content-Type": "application/json" };
    const key = config.apiKey.trim();
    if (key) headers.Authorization = `Bearer ${key}`;
    return headers;
}

export function openAIUrl(config: ProviderConfig): string {
    const base = config.baseUrl.trim().replace(/\/+$/, "");
    return `${base}/chat/completions`;
}

export function parseOpenAIResponse(json: any): string {
    const content = json?.choices?.[0]?.message?.content;
    if (typeof content !== "string") throw new Error("OpenAI: no content in response");
    return content.trim();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run test/openai.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/openai.ts test/openai.test.ts
git commit -m "feat: OpenAI-compatible request/response helpers with tests"
```

---

## Task 5: Anthropic provider (TDD)

**Files:**
- Create: `src/core/anthropic.ts`
- Test: `test/anthropic.test.ts`

- [ ] **Step 1: Write the failing test — `test/anthropic.test.ts`**

```ts
import { describe, expect, it } from "vitest";

import { anthropicUrl, buildAnthropicBody, buildAnthropicHeaders, parseAnthropicResponse } from "../src/core/anthropic";
import { AiRequest, ProviderConfig } from "../src/core/types";

const config: ProviderConfig = {
    provider: "anthropic",
    baseUrl: "",
    model: "claude-3-5-sonnet-20241022",
    apiKey: "ak-test",
    maxTokens: 256
};
const req: AiRequest = { system: "SYS", messages: [{ role: "user", content: "hi" }] };

describe("anthropic", () => {
    it("builds a body with a top-level system field", () => {
        expect(buildAnthropicBody(req, config)).toEqual({
            model: "claude-3-5-sonnet-20241022",
            max_tokens: 256,
            system: "SYS",
            messages: [{ role: "user", content: "hi" }]
        });
    });
    it("sets the api key and version headers", () => {
        const h = buildAnthropicHeaders(config);
        expect(h["x-api-key"]).toBe("ak-test");
        expect(h["anthropic-version"]).toBe("2023-06-01");
        expect(h["anthropic-dangerous-direct-browser-access"]).toBe("true");
    });
    it("defaults the base url to the public api", () => {
        expect(anthropicUrl(config)).toBe("https://api.anthropic.com/v1/messages");
    });
    it("honors a custom base url", () => {
        expect(anthropicUrl({ ...config, baseUrl: "http://localhost:8080/" })).toBe("http://localhost:8080/v1/messages");
    });
    it("parses the first text block (trimmed)", () => {
        expect(parseAnthropicResponse({ content: [{ type: "text", text: " hey " }] })).toBe("hey");
    });
    it("throws on a malformed response", () => {
        expect(() => parseAnthropicResponse({})).toThrow();
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run test/anthropic.test.ts`
Expected: FAIL — cannot resolve `../src/core/anthropic`.

- [ ] **Step 3: Write `src/core/anthropic.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { AiRequest, ProviderConfig } from "./types";

const ANTHROPIC_VERSION = "2023-06-01";
const DEFAULT_BASE = "https://api.anthropic.com";

export function buildAnthropicBody(req: AiRequest, config: ProviderConfig) {
    return {
        model: config.model,
        max_tokens: config.maxTokens,
        system: req.system,
        messages: req.messages
    };
}

export function buildAnthropicHeaders(config: ProviderConfig): Record<string, string> {
    return {
        "Content-Type": "application/json",
        "x-api-key": config.apiKey.trim(),
        "anthropic-version": ANTHROPIC_VERSION,
        "anthropic-dangerous-direct-browser-access": "true"
    };
}

export function anthropicUrl(config: ProviderConfig): string {
    const base = (config.baseUrl.trim() || DEFAULT_BASE).replace(/\/+$/, "");
    return `${base}/v1/messages`;
}

export function parseAnthropicResponse(json: any): string {
    const text = json?.content?.[0]?.text;
    if (typeof text !== "string") throw new Error("Anthropic: no text in response");
    return text.trim();
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run test/anthropic.test.ts`
Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/core/anthropic.ts test/anthropic.test.ts
git commit -m "feat: Anthropic request/response helpers with tests"
```

---

## Task 6: Provider dispatch `chat()` (TDD)

**Files:**
- Create: `src/core/chat.ts`
- Test: `test/chat.test.ts`

- [ ] **Step 1: Write the failing test — `test/chat.test.ts`**

```ts
import { describe, expect, it, vi } from "vitest";

import { chat, PostFn } from "../src/core/chat";
import { AiRequest, ProviderConfig } from "../src/core/types";

const req: AiRequest = { system: "SYS", messages: [{ role: "user", content: "hi" }] };

describe("chat", () => {
    it("routes openai requests and returns parsed content", async () => {
        const post: PostFn = vi.fn(async (url, _headers, body) => {
            expect(url).toContain("/chat/completions");
            expect(JSON.parse(body).messages[0]).toEqual({ role: "system", content: "SYS" });
            return { ok: true, status: 200, text: JSON.stringify({ choices: [{ message: { content: "hi there" } }] }) };
        });
        const config: ProviderConfig = { provider: "openai", baseUrl: "https://x/v1", model: "m", apiKey: "k", maxTokens: 10 };
        expect(await chat(req, config, post)).toBe("hi there");
    });

    it("routes anthropic requests and returns parsed text", async () => {
        const post: PostFn = vi.fn(async url => {
            expect(url).toContain("/v1/messages");
            return { ok: true, status: 200, text: JSON.stringify({ content: [{ type: "text", text: "yo" }] }) };
        });
        const config: ProviderConfig = { provider: "anthropic", baseUrl: "", model: "m", apiKey: "k", maxTokens: 10 };
        expect(await chat(req, config, post)).toBe("yo");
    });

    it("throws on a non-ok response", async () => {
        const post: PostFn = async () => ({ ok: false, status: 401, text: "unauthorized" });
        const config: ProviderConfig = { provider: "openai", baseUrl: "https://x/v1", model: "m", apiKey: "", maxTokens: 10 };
        await expect(chat(req, config, post)).rejects.toThrow(/401/);
    });
});
```

- [ ] **Step 2: Run test to verify it fails**

Run: `pnpm vitest run test/chat.test.ts`
Expected: FAIL — cannot resolve `../src/core/chat`.

- [ ] **Step 3: Write `src/core/chat.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { anthropicUrl, buildAnthropicBody, buildAnthropicHeaders, parseAnthropicResponse } from "./anthropic";
import { buildOpenAIBody, buildOpenAIHeaders, openAIUrl, parseOpenAIResponse } from "./openai";
import { AiRequest, ProviderConfig } from "./types";

export interface PostResult {
    ok: boolean;
    status: number;
    text: string;
}

/** Transport function — injected so dispatch logic stays testable. */
export type PostFn = (url: string, headers: Record<string, string>, body: string) => Promise<PostResult>;

/** Build the request for the configured provider, send it, and parse the reply. */
export async function chat(req: AiRequest, config: ProviderConfig, post: PostFn): Promise<string> {
    let url: string;
    let headers: Record<string, string>;
    let body: unknown;
    let parse: (json: any) => string;

    if (config.provider === "anthropic") {
        url = anthropicUrl(config);
        headers = buildAnthropicHeaders(config);
        body = buildAnthropicBody(req, config);
        parse = parseAnthropicResponse;
    } else {
        url = openAIUrl(config);
        headers = buildOpenAIHeaders(config);
        body = buildOpenAIBody(req, config);
        parse = parseOpenAIResponse;
    }

    const res = await post(url, headers, JSON.stringify(body));
    if (!res.ok) throw new Error(`AI request failed: ${res.status} ${res.text.slice(0, 200)}`);
    return parse(JSON.parse(res.text));
}
```

- [ ] **Step 4: Run test to verify it passes**

Run: `pnpm vitest run test/chat.test.ts`
Expected: PASS.

- [ ] **Step 5: Run the whole suite**

Run: `pnpm test`
Expected: all files pass (guards, context, openai, anthropic, chat).

- [ ] **Step 6: Commit**

```bash
git add src/core/chat.ts test/chat.test.ts
git commit -m "feat: provider dispatch with injected transport and tests"
```

---

## Task 7: Vencord settings module (glue)

**Files:**
- Create: `plugin/settings.ts`

> Glue file — not compiled in the dev repo. Verified by Vencord's `tsc` in Task 13.

- [ ] **Step 1: Write `plugin/settings.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { definePluginSettings } from "@api/Settings";
import { OptionType } from "@utils/types";

import { HandledFriend } from "./core/types";
import { FriendManager } from "./ui/FriendManager";

export const settings = definePluginSettings({
    enabled: {
        type: OptionType.BOOLEAN,
        description: "Master toggle for AI auto-reply (also on the chat-bar button)",
        default: false
    },
    provider: {
        type: OptionType.SELECT,
        description: "AI provider",
        options: [
            { label: "OpenAI-compatible (OpenAI, Ollama, LM Studio, OpenRouter, ...)", value: "openai", default: true },
            { label: "Anthropic (Claude)", value: "anthropic" }
        ]
    },
    baseUrl: {
        type: OptionType.STRING,
        description: "API base URL. OpenAI: https://api.openai.com/v1 — Ollama: http://localhost:11434/v1 — Anthropic: leave blank for default",
        default: "https://api.openai.com/v1"
    },
    model: {
        type: OptionType.STRING,
        description: "Model name (e.g. gpt-4o-mini, llama3, claude-3-5-sonnet-20241022)",
        default: "gpt-4o-mini"
    },
    apiKey: {
        type: OptionType.STRING,
        description: "API key (leave blank for local/no-key servers)",
        default: ""
    },
    maxTokens: {
        type: OptionType.NUMBER,
        description: "Maximum tokens in the AI reply",
        default: 512
    },
    globalInstruction: {
        type: OptionType.STRING,
        description: "Global base instruction, always applied",
        default: "You are replying on my behalf in a Discord DM. Reply naturally and briefly to any message as if you were me."
    },
    handledFriendsJson: {
        type: OptionType.STRING,
        description: "Internal storage for the handled-friends list — use the picker below, do not edit by hand",
        default: "[]"
    },
    friends: {
        type: OptionType.COMPONENT,
        description: "Handled friends",
        component: FriendManager
    }
});

export function getHandledFriends(): HandledFriend[] {
    try {
        const parsed = JSON.parse(settings.store.handledFriendsJson || "[]");
        return Array.isArray(parsed) ? parsed : [];
    } catch {
        return [];
    }
}

export function setHandledFriends(list: HandledFriend[]): void {
    settings.store.handledFriendsJson = JSON.stringify(list);
}
```

- [ ] **Step 2: Commit**

```bash
git add plugin/settings.ts
git commit -m "feat: plugin settings schema + handled-friends persistence"
```

---

## Task 8: Native HTTP module + renderer bridge (glue)

**Files:**
- Create: `plugin/native.ts`
- Create: `plugin/request.ts`

- [ ] **Step 1: Write `plugin/native.ts` (runs in Electron main process)**

```ts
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
```

- [ ] **Step 2: Write `plugin/request.ts` (renderer bridge → PostFn)**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { PluginNative } from "@utils/types";

import { PostFn } from "./core/chat";

const Native = VencordNative.pluginHelpers.AIAutoReply as PluginNative<typeof import("./native")>;

export const post: PostFn = (url, headers, body) => Native.post(url, headers, body);
```

- [ ] **Step 3: Commit**

```bash
git add plugin/native.ts plugin/request.ts
git commit -m "feat: native HTTP POST module + renderer bridge (CORS bypass)"
```

---

## Task 9: Message handler (glue)

**Files:**
- Create: `plugin/handler.ts`

- [ ] **Step 1: Write `plugin/handler.ts`**

```ts
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Logger } from "@utils/Logger";
import { sendMessage } from "@utils/discord";
import { ChannelStore, MessageStore, UserStore } from "@webpack/common";

import { chat } from "./core/chat";
import { buildContext, RawHistoryMessage } from "./core/context";
import { shouldHandle } from "./core/guards";
import { ProviderConfig, ProviderType, RawMessage } from "./core/types";
import { post } from "./request";
import { getHandledFriends, settings } from "./settings";

const logger = new Logger("AIAutoReply");
const inFlight = new Set<string>();
const HISTORY_LIMIT = 15;

export async function handleMessageCreate({ message, optimistic }: { message: any; optimistic: boolean; }) {
    if (optimistic) return;

    const channelId: string = message.channel_id;
    const channel = ChannelStore.getChannel(channelId);
    if (!channel) return;

    const currentUserId = UserStore.getCurrentUser()?.id;
    const handled = getHandledFriends();

    const raw: RawMessage = {
        authorId: message.author?.id,
        isBot: Boolean(message.author?.bot),
        content: message.content ?? "",
        channelType: channel.type
    };

    if (!shouldHandle(raw, {
        enabled: settings.store.enabled,
        currentUserId,
        handledIds: new Set(handled.map(f => f.id)),
        inFlight,
        channelId
    })) return;

    inFlight.add(channelId);
    try {
        const config: ProviderConfig = {
            provider: settings.store.provider as ProviderType,
            baseUrl: settings.store.baseUrl,
            model: settings.store.model,
            apiKey: settings.store.apiKey,
            maxTokens: settings.store.maxTokens
        };
        if (!config.model.trim()) {
            logger.warn("No model configured — skipping reply.");
            return;
        }

        const stored = (MessageStore.getMessages(channelId)?._array ?? []) as any[];
        const history: RawHistoryMessage[] = stored.map(m => ({ authorId: m.author?.id, content: m.content ?? "" }));
        // The just-received message may not be in the store yet — make sure it is.
        if (!stored.some(m => m.id === message.id)) {
            history.push({ authorId: raw.authorId, content: raw.content });
        }

        const friend = handled.find(f => f.id === raw.authorId);
        const request = buildContext({
            history,
            currentUserId,
            globalInstruction: settings.store.globalInstruction,
            friendAddon: friend?.addon ?? "",
            limit: HISTORY_LIMIT
        });

        const reply = await chat(request, config, post);
        if (reply.trim()) sendMessage(channelId, { content: reply });
    } catch (e) {
        logger.error("Failed to generate or send reply:", e);
    } finally {
        inFlight.delete(channelId);
    }
}
```

- [ ] **Step 2: Commit**

```bash
git add plugin/handler.ts
git commit -m "feat: MESSAGE_CREATE handler orchestration"
```

---

## Task 10: Chat-bar toggle button (glue)

**Files:**
- Create: `plugin/ui/ChatBarToggle.tsx`

- [ ] **Step 1: Write `plugin/ui/ChatBarToggle.tsx`**

```tsx
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { ChatBarButton, ChatBarButtonFactory } from "@api/ChatButtons";
import { IconComponent } from "@utils/types";

import { settings } from "../settings";

export const AiIcon: IconComponent = ({ height = 20, width = 20, className }) => (
    <svg width={width} height={height} className={className} viewBox="0 0 24 24" fill="currentColor">
        <path d="M12 2a2 2 0 0 1 2 2v1h3a3 3 0 0 1 3 3v8a3 3 0 0 1-3 3H7a3 3 0 0 1-3-3V8a3 3 0 0 1 3-3h3V4a2 2 0 0 1 2-2Zm-3 9a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3Zm6 0a1.5 1.5 0 1 0 0 3 1.5 1.5 0 0 0 0-3ZM2 11a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1Zm20 0a1 1 0 0 1 1 1v2a1 1 0 1 1-2 0v-2a1 1 0 0 1 1-1Z" />
    </svg>
);

export const AiReplyToggle: ChatBarButtonFactory = ({ isMainChat }) => {
    const { enabled } = settings.use(["enabled"]);
    if (!isMainChat) return null;

    return (
        <ChatBarButton
            tooltip={enabled ? "AI Auto-Reply: ON (click to disable)" : "AI Auto-Reply: OFF (click to enable)"}
            onClick={() => (settings.store.enabled = !settings.store.enabled)}
        >
            <AiIcon className={enabled ? undefined : "vc-aiautoreply-off"} />
        </ChatBarButton>
    );
};
```

- [ ] **Step 2: Commit**

```bash
git add plugin/ui/ChatBarToggle.tsx
git commit -m "feat: chat-bar toggle button"
```

---

## Task 11: Friend manager settings component (glue)

**Files:**
- Create: `plugin/ui/FriendManager.tsx`

- [ ] **Step 1: Write `plugin/ui/FriendManager.tsx`**

```tsx
/*
 * Vencord, a Discord client mod
 * Copyright (c) 2025 Vendicated and contributors
 * SPDX-License-Identifier: GPL-3.0-or-later
 */

import { Flex } from "@components/Flex";
import { Button, Forms, RelationshipStore, TextInput, useState, UserStore } from "@webpack/common";

import { HandledFriend } from "../core/types";
import { getHandledFriends, setHandledFriends } from "../settings";

function displayName(user: any, fallback: string): string {
    if (!user) return fallback;
    return user.globalName ?? user.username ?? fallback;
}

export function FriendManager() {
    const [friends, setFriends] = useState<HandledFriend[]>(getHandledFriends());
    const [search, setSearch] = useState("");

    function persist(next: HandledFriend[]) {
        setFriends(next);
        setHandledFriends(next);
    }
    function add(id: string) {
        if (friends.some(f => f.id === id)) return;
        persist([...friends, { id, addon: "" }]);
        setSearch("");
    }
    function remove(id: string) {
        persist(friends.filter(f => f.id !== id));
    }
    function setAddon(id: string, addon: string) {
        persist(friends.map(f => (f.id === id ? { ...f, addon } : f)));
    }

    const handledIds = new Set(friends.map(f => f.id));
    const q = search.trim().toLowerCase();
    const results = q
        ? RelationshipStore.getFriendIDs()
            .map(id => UserStore.getUser(id))
            .filter(u => u && !handledIds.has(u.id))
            .filter(u => displayName(u, "").toLowerCase().includes(q) || (u.username ?? "").toLowerCase().includes(q))
            .slice(0, 8)
        : [];

    return (
        <Forms.FormSection>
            <Forms.FormTitle>Handled friends</Forms.FormTitle>
            <Forms.FormText>Search your friends and add the ones the AI should auto-reply to. Each can have its own extra instructions.</Forms.FormText>

            <TextInput value={search} onChange={setSearch} placeholder="Search friends…" />
            {results.map(u => (
                <Flex key={u.id} style={{ alignItems: "center", gap: "8px", marginTop: "4px" }}>
                    <Forms.FormText style={{ flex: 1 }}>{displayName(u, u.id)} ({u.username})</Forms.FormText>
                    <Button size={Button.Sizes.SMALL} onClick={() => add(u.id)}>Add</Button>
                </Flex>
            ))}

            <Forms.FormDivider style={{ margin: "12px 0" }} />

            {friends.length === 0 && <Forms.FormText>No friends added yet.</Forms.FormText>}
            {friends.map(f => {
                const u = UserStore.getUser(f.id);
                return (
                    <div key={f.id} style={{ marginBottom: "10px" }}>
                        <Flex style={{ alignItems: "center", gap: "8px" }}>
                            <Forms.FormTitle style={{ flex: 1, margin: 0 }}>{displayName(u, f.id)}</Forms.FormTitle>
                            <Button size={Button.Sizes.SMALL} color={Button.Colors.RED} onClick={() => remove(f.id)}>Remove</Button>
                        </Flex>
                        <TextInput
                            value={f.addon}
                            onChange={(v: string) => setAddon(f.id, v)}
                            placeholder="Optional per-friend instructions (e.g. be flirty, pretend you're a pirate)"
                        />
                    </div>
                );
            })}
        </Forms.FormSection>
    );
}
```

- [ ] **Step 2: Commit**

```bash
git add plugin/ui/FriendManager.tsx
git commit -m "feat: searchable friend manager settings component"
```

---

## Task 12: Plugin entry point (glue)

**Files:**
- Create: `plugin/index.tsx`

- [ ] **Step 1: Write `plugin/index.tsx`**

```tsx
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
```

- [ ] **Step 2: Commit**

```bash
git add plugin/index.tsx
git commit -m "feat: AIAutoReply plugin entry point"
```

---

## Task 13: Sync, build, inject, and smoke-test

**Files:**
- Modify: none (operational task)

- [ ] **Step 1: Run the full unit suite one more time**

Run: `pnpm test`
Expected: all suites pass.

- [ ] **Step 2: Sync the plugin into Vencord**

Run: `pnpm sync`
Expected: prints `Synced AIAutoReply -> D:\tools\repos\Vencord\src\userplugins\aiAutoReply`.

- [ ] **Step 3: Install Vencord deps (first time only)**

Run:
```bash
cd /d/tools/repos/Vencord
pnpm install
```
Expected: completes without errors.

- [ ] **Step 4: Typecheck the glue via Vencord's compiler**

Run (from `D:\tools\repos\Vencord`): `pnpm testTsc`
Expected: PASS (no type errors). If errors reference `src/userplugins/aiAutoReply`, fix the glue file, re-run `pnpm sync` from the dev repo, and re-run `pnpm testTsc`.

- [ ] **Step 5: Build Vencord with the plugin bundled**

Run (from `D:\tools\repos\Vencord`): `pnpm build`
Expected: build succeeds; output written to `dist/`.

- [ ] **Step 6: Inject into Discord/Vesktop**

Run (from `D:\tools\repos\Vencord`): `pnpm inject`
Then follow the prompt to select the Discord (or Vesktop) install to patch. Fully quit and reopen Discord afterward.

- [ ] **Step 7: Configure the plugin in-app**

1. Open Discord → User Settings → Vencord → Plugins → enable **AIAutoReply**.
2. Open its settings cog: set **provider**, **base URL**, **model**, **API key** (blank for local), and the **global instruction**.
   - Quick local option: run `ollama serve` + `ollama pull llama3`, set provider = OpenAI-compatible, base URL = `http://localhost:11434/v1`, model = `llama3`, key = blank.
3. In the **friends** picker, search a friend and click **Add**; optionally type a per-friend instruction.

- [ ] **Step 8: Smoke-test the happy path**

1. Click the **chat-bar toggle** so it shows ON (or enable the master toggle in settings).
2. From a second account or a willing friend, send yourself a DM.
3. Expected: within a few seconds a reply is generated and sent automatically in that DM.
4. Open the dev console (Ctrl+Shift+I) and confirm no `AIAutoReply` errors logged.

- [ ] **Step 9: Smoke-test the guards**

1. Toggle the plugin **OFF** → DM yourself again → expected: no auto-reply.
2. Toggle ON, then DM from a friend **not** in the handled list → expected: no auto-reply.
3. Confirm the plugin never replies to your own messages (no self-loop).

- [ ] **Step 10: Final commit**

```bash
cd /d/tools/repos/AIAutoReply
git add -A
git commit -m "chore: AIAutoReply ready — synced, built, smoke-tested"
```

---

## Self-Review Notes

- **Spec coverage:** provider config (Tasks 4–7), layered persona (Task 3 + settings/friend addon), DM-only guard (Task 2), full-auto instant send (Task 9 `sendMessage`), searchable friend picker (Task 11), chat-bar toggle (Task 10), in-flight/self/bot guards (Task 2 + handler), error-swallowing (Task 9 try/catch), build & install (Task 13) — all mapped.
- **Out of scope (per spec):** no typing indicator, no delay/debounce, no group DMs/servers, no draft mode. None appear in the plan.
- **Type consistency:** `ProviderConfig`, `AiRequest`, `ChatMessage`, `RawMessage`, `HandledFriend`, `PostFn`, `RawHistoryMessage`, `GuardContext` are defined once and reused with identical shapes across tasks. `shouldHandle`/`buildContext`/`chat`/`buildOpenAIBody`/`buildAnthropicBody` names are consistent between definition and call sites.
- **Known risk to watch during smoke test:** the exact `@webpack/common` component prop APIs (`Button.Sizes`, `TextInput.onChange` signature, `Forms.*`) and `MessageStore.getMessages(...)._array` are the most likely to need a small tweak against the live build; Task 13 Step 4 (`testTsc`) catches type-level mismatches before runtime.
