// auth.js — passwordless "claim + cookie" identity.
//
// The prototype is passwordless: a caller types a handle and they're in. We
// keep that friendliness but hand each device a signed token cookie so the
// board can (a) remember the handle for "welcome back" and (b) optionally
// reserve a handle to the device that first claimed it.
//
// STRICT_CLAIM (env SB_STRICT_CLAIM=1) turns on hard claiming: re-using a
// handle from a different device is rejected. Default is off — the board
// stays friendly, the cookie is just a convenience + presence key.

import crypto from "node:crypto";

const COOKIE = "sb_token";
const SECRET = process.env.SB_SECRET || "switchboard-dev-secret-change-me";
export const STRICT_CLAIM = process.env.SB_STRICT_CLAIM === "1";

// token = "<random>.<hmac>" — opaque to the client, verifiable by us.
export function mintToken() {
  const raw = crypto.randomBytes(18).toString("base64url");
  const sig = crypto.createHmac("sha256", SECRET).update(raw).digest("base64url").slice(0, 22);
  return `${raw}.${sig}`;
}

export function validToken(token) {
  if (typeof token !== "string" || !token.includes(".")) return false;
  const [raw, sig] = token.split(".");
  if (!raw || !sig) return false;
  const expect = crypto.createHmac("sha256", SECRET).update(raw).digest("base64url").slice(0, 22);
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expect));
}

export function readCookies(req) {
  const header = req.headers.cookie;
  const out = {};
  if (!header) return out;
  for (const part of header.split(";")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    out[part.slice(0, i).trim()] = decodeURIComponent(part.slice(i + 1).trim());
  }
  return out;
}

export function getToken(req) {
  const t = readCookies(req)[COOKIE];
  return t && validToken(t) ? t : null;
}

export function setTokenCookie(res, token) {
  const oneYear = 60 * 60 * 24 * 365;
  res.append(
    "Set-Cookie",
    `${COOKIE}=${encodeURIComponent(token)}; Path=/; Max-Age=${oneYear}; HttpOnly; SameSite=Lax`
  );
}
