/**
 * npm run verify [-- <manifest> <data dir>]
 * Re-checks a finished close without any model or API key. Defaults: out/close-manifest.json, data/.
 */
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { verifyManifest, type Manifest } from "./proof.js"

const [file = join(process.cwd(), "out", "close-manifest.json"), dir = join(process.cwd(), "data")] = process.argv.slice(2)
const m: Manifest = JSON.parse(readFileSync(file, "utf8"))
const t0 = Date.now()
const { ok, checks } = verifyManifest(m, dir)
console.log(`\nProof of Close · ${m.protocol} · root ${m.root.slice(0, 16)}…\n`)
for (const c of checks) console.log(`  ${c.ok ? "\x1b[32m✓\x1b[0m" : "\x1b[31m✗\x1b[0m"} ${c.name.padEnd(56)} ${c.detail}`)
console.log(`\n${ok ? "\x1b[32mVERIFIED\x1b[0m: every decision re-checked against the source files" : "\x1b[31mNOT VERIFIED\x1b[0m"} in ${Date.now() - t0} ms, no model used.\n`)
process.exit(ok ? 0 : 1)
