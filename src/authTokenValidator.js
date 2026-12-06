/**
 * @module authTokenValidator
 * @author Aryan Singla
 * @description Backend Authentication, Password Strength & Pagination Utilities
 * for NexaVentory REST APIs and MongoDB query optimization.
 */

const crypto = require("crypto");

/**
 * Validates registration/login password strength.
 * Requires minimum 8 characters, at least 1 uppercase, 1 lowercase, and 1 digit.
 * @param {string} password
 * @returns {{ valid: boolean, errors: string[] }}
 */
function validatePasswordStrength(password) {
  const errors = [];
  if (typeof password !== "string" || password.length < 8) {
    errors.push("Password must be at least 8 characters long.");
  }
  if (!/[A-Z]/.test(password || "")) {
    errors.push("Password must contain at least one uppercase letter.");
  }
  if (!/[a-z]/.test(password || "")) {
    errors.push("Password must contain at least one lowercase letter.");
  }
  if (!/[0-9]/.test(password || "")) {
    errors.push("Password must contain at least one numeric digit.");
  }
  return { valid: errors.length === 0, errors };
}

/**
 * Strips sensitive fields (password, internal tokens) before sending user JSON.
 * @param {Object} userDoc
 * @returns {Object|null}
 */
function sanitizeUserResponse(userDoc) {
  if (!userDoc) return null;
  const plain = typeof userDoc.toObject === "function" ? userDoc.toObject() : { ...userDoc };
  delete plain.password;
  delete plain.__v;
  return plain;
}

/**
 * Computes MongoDB skip/limit pagination metadata for high-volume collections.
 * @param {number|string} page
 * @param {number|string} limit
 * @param {number} totalCount
 * @returns {{ page: number, limit: number, skip: number, totalPages: number, hasNext: boolean }}
 */
function buildPaginationMeta(page = 1, limit = 20, totalCount = 0) {
  const safePage = Math.max(1, parseInt(page, 10) || 1);
  const safeLimit = Math.min(100, Math.max(1, parseInt(limit, 10) || 20));
  const totalPages = Math.max(1, Math.ceil(totalCount / safeLimit));
  return {
    page: safePage,
    limit: safeLimit,
    skip: (safePage - 1) * safeLimit,
    totalPages,
    hasNext: safePage < totalPages
  };
}

/**
 * Generates a cryptographically secure request correlation ID for API audit logs.
 * @returns {string}
 */
function generateRequestId() {
  return `nv_${crypto.randomBytes(8).toString("hex")}`;
}

module.exports = {
  validatePasswordStrength,
  sanitizeUserResponse,
  buildPaginationMeta,
  generateRequestId
};

if (require.main === module) {
  const assert = require("assert");
  assert.strictEqual(validatePasswordStrength("Nexa2026!").valid, true);
  assert.strictEqual(validatePasswordStrength("weak").valid, false);
  assert.deepStrictEqual(
    sanitizeUserResponse({ _id: "1", name: "Aryan", password: "secret", __v: 0 }),
    { _id: "1", name: "Aryan" }
  );
  const meta = buildPaginationMeta(2, 10, 35);
  assert.strictEqual(meta.skip, 10);
  assert.strictEqual(meta.totalPages, 4);
  assert.strictEqual(meta.hasNext, true);
  console.log("[PASS] authTokenValidator self-tests succeeded:", generateRequestId());
}
