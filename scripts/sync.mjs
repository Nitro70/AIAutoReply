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
