import { rm } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { buildTencentEntry } from "./build-tencent-entry.mjs";

const output = fileURLToPath(new URL("../dist/site/", import.meta.url));
await rm(output, { recursive: true, force: true });
await buildTencentEntry(output);
