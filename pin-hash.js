// =========================================================
// pin-hash.js - makes PINs and turns a PIN into a scrambled code (a "hash")
// The school's real PIN is never stored online. Only the scrambled code is,
// so reading the database does not reveal the PIN.
// =========================================================

// Capital letters and numbers, without look-alikes (no 0/O, 1/I/L)
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

function randomBytes(count) {
  const bytes = new Uint8Array(count);
  crypto.getRandomValues(bytes);
  return bytes;
}

// A new random PIN like  K7M2-X9QD
export function makePin() {
  const letters = Array.from(randomBytes(8), function (b) {
    return ALPHABET[b % ALPHABET.length];
  }).join("");
  return letters.slice(0, 4) + "-" + letters.slice(4);
}

// Ignore capitals, spaces and the dash when comparing PINs
export function normalizePin(pin) {
  return String(pin).toUpperCase().replace(/[\s-]/g, "");
}

// A random "salt" makes two schools with the same PIN get different codes.
export function makeSalt() {
  return Array.from(randomBytes(16), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
}

export async function hashPin(pin, salt) {
  const encoder = new TextEncoder();
  const key = await crypto.subtle.importKey("raw", encoder.encode(normalizePin(pin)), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits(
    { name: "PBKDF2", hash: "SHA-256", salt: encoder.encode(salt), iterations: 100000 },
    key,
    256
  );
  return Array.from(new Uint8Array(bits), function (b) { return b.toString(16).padStart(2, "0"); }).join("");
}
