#!/usr/bin/env node
// Encrypts a locked project so the public site can't read it without the passcode.
//
//   TRACKER_PASSCODE=xxxx node lock.mjs <id>
//
// Reads locked/<id>.json (plain, never uploaded) and writes projects/<id>.json (encrypted).
// The passcode is never saved anywhere. index.html asks for it and decrypts in the browser.
// Same recipe on both sides: PBKDF2-SHA256 turns the passcode into a key, AES-GCM encrypts.
// A short passcode can still be guessed by a computer; this keeps out casual visitors.
import { readFileSync, writeFileSync } from "node:fs";
import { webcrypto as crypto } from "node:crypto";

const id = process.argv[2];
const pass = process.env.TRACKER_PASSCODE;
if (!id || !pass) {
  console.error("usage: TRACKER_PASSCODE=xxxx node lock.mjs <id>");
  process.exit(1);
}

const ITER = 600000;
const plain = readFileSync(new URL(`locked/${id}.json`, import.meta.url), "utf8");
JSON.parse(plain); // refuse to encrypt broken JSON
const meta = JSON.parse(plain).meta || {};

const salt = crypto.getRandomValues(new Uint8Array(16));
const iv = crypto.getRandomValues(new Uint8Array(12));
const base = await crypto.subtle.importKey("raw", new TextEncoder().encode(pass), "PBKDF2", false, ["deriveKey"]);
const key = await crypto.subtle.deriveKey({ name: "PBKDF2", salt, iterations: ITER, hash: "SHA-256" },
  base, { name: "AES-GCM", length: 256 }, false, ["encrypt", "decrypt"]);
const data = new Uint8Array(await crypto.subtle.encrypt({ name: "AES-GCM", iv }, key, new TextEncoder().encode(plain)));

// Check it opens again before writing.
const back = new TextDecoder().decode(await crypto.subtle.decrypt({ name: "AES-GCM", iv }, key, data));
if (back !== plain) { console.error("round trip failed, nothing written"); process.exit(1); }

const b64 = u => Buffer.from(u).toString("base64");
const out = {
  locked: true,
  // Only these show without the passcode: the card on the hub.
  meta: { title: meta.title || id, subtitle: meta.lockedSubtitle || "Locked. Open it and enter the passcode.", updated: meta.updated },
  kdf: { name: "PBKDF2", hash: "SHA-256", iterations: ITER, salt: b64(salt) },
  iv: b64(iv),
  data: b64(data),
};
writeFileSync(new URL(`projects/${id}.json`, import.meta.url), JSON.stringify(out, null, 1) + "\n");
console.log(`projects/${id}.json written (encrypted, ${data.length} bytes)`);
