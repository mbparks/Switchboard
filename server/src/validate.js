// validate.js — server-side input validation. Never trust the client.

export const HANDLE_RE = /^[A-Z0-9_]{1,16}$/;
export const SUBJECT_MAX = 80;
export const BODY_MAX = 4000; // generous ceiling; the UI suggests ~80 columns

// A loose v4-ish uuid check. The client may supply ids for optimistic UI;
// anything that doesn't look like a uuid is rejected and the server mints one.
export const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function normalizeHandle(raw) {
  return String(raw == null ? "" : raw).trim().toUpperCase();
}

export function validHandle(raw) {
  return HANDLE_RE.test(normalizeHandle(raw));
}

// Returns { ok, value } or { ok:false, error }. Collapses CRLF, trims, and
// enforces a length budget.
export function checkText(raw, { max, field }) {
  if (typeof raw !== "string") return { ok: false, error: `${field} is required` };
  const value = raw.replace(/\r\n/g, "\n").trim();
  if (!value) return { ok: false, error: `${field} cannot be empty` };
  if (value.length > max) return { ok: false, error: `${field} exceeds ${max} characters` };
  return { ok: true, value };
}

export function checkSubject(raw) {
  return checkText(raw, { max: SUBJECT_MAX, field: "subject" });
}

export function checkBody(raw) {
  return checkText(raw, { max: BODY_MAX, field: "body" });
}

export function isUuid(raw) {
  return typeof raw === "string" && UUID_RE.test(raw);
}
