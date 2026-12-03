/**
 * @module receiptOcrNormalizer
 * @author Pushkar Jassal
 * @description Multimodal OCR Post-Processor & JSON Sanitizer for Google Gemini
 * Vision receipt extraction in NexaVentory.
 */

const CATEGORY_KEYWORDS = {
  Utilities: ["electricity", "power", "water", "internet", "broadband", "wifi", "gas", "bill"],
  Logistics: ["freight", "shipping", "courier", "transport", "fuel", "diesel", "delivery"],
  Supplies: ["stationery", "paper", "office", "packaging", "box", "ink", "toner", "amazon"],
  Maintenance: ["repair", "service", "cleaning", "hardware", "plumbing", "electrical"]
};

/**
 * Extracts and parses a JSON object from raw LLM/Gemini text output
 * (handles markdown code fences or surrounding commentary).
 * @param {string} rawText
 * @returns {Object}
 */
function extractJsonFromGeminiText(rawText) {
  if (typeof rawText !== "string" || !rawText.trim()) {
    throw new Error("Empty OCR response received from Gemini Vision.");
  }
  const cleaned = rawText.replace(/```json|```/gi, "").trim();
  const match = cleaned.match(/\{[\s\S]*\}/);
  if (!match) {
    throw new Error("No valid JSON object found in OCR output.");
  }
  return JSON.parse(match[0]);
}

/**
 * Parses currency strings like "₹1,450.50" or "$99.00" into a clean float.
 * @param {number|string} rawAmount
 * @returns {number}
 */
function normalizeCurrencyAmount(rawAmount) {
  if (typeof rawAmount === "number" && Number.isFinite(rawAmount)) {
    return Math.max(0, Number(rawAmount.toFixed(2)));
  }
  const numeric = String(rawAmount || "0").replace(/[^0-9.]/g, "");
  const parsed = parseFloat(numeric);
  return Number.isFinite(parsed) ? Math.max(0, Number(parsed.toFixed(2))) : 0;
}

/**
 * Infers an expense category from vendor name and receipt description.
 * @param {string} vendorName
 * @param {string} description
 * @returns {string}
 */
function inferExpenseCategory(vendorName = "", description = "") {
  const haystack = `${vendorName} ${description}`.toLowerCase();
  for (const [category, keywords] of Object.entries(CATEGORY_KEYWORDS)) {
    if (keywords.some((kw) => haystack.includes(kw))) {
      return category;
    }
  }
  return "Operations";
}

/**
 * Normalizes a raw Gemini OCR payload into a strict NexaVentory Expense schema object.
 * @param {string|Object} rawPayload
 * @returns {{ vendorName: string, amount: number, date: string, description: string, category: string }}
 */
function normalizeReceiptPayload(rawPayload) {
  const data = typeof rawPayload === "string" ? extractJsonFromGeminiText(rawPayload) : { ...rawPayload };
  const vendorName = String(data.vendorName || "Unknown Vendor").trim().slice(0, 100);
  const amount = normalizeCurrencyAmount(data.amount);
  const rawDate = String(data.date || "").trim();
  const date = /^\d{4}-\d{2}-\d{2}$/.test(rawDate)
    ? rawDate
    : new Date().toISOString().slice(0, 10);
  const description = String(data.description || "Scanned Receipt Expense").trim().slice(0, 120);
  const category = data.category || inferExpenseCategory(vendorName, description);

  return { vendorName, amount, date, description, category };
}

module.exports = {
  extractJsonFromGeminiText,
  normalizeCurrencyAmount,
  inferExpenseCategory,
  normalizeReceiptPayload
};

if (require.main === module) {
  const assert = require("assert");
  const sampleRaw = '```json\n{"vendorName":"Amazon Business","amount":"₹1,250.75","date":"2026-11-20","description":"Office Packaging Boxes"}\n```';
  const normalized = normalizeReceiptPayload(sampleRaw);
  assert.strictEqual(normalized.vendorName, "Amazon Business");
  assert.strictEqual(normalized.amount, 1250.75);
  assert.strictEqual(normalized.date, "2026-11-20");
  assert.strictEqual(normalized.category, "Supplies");
  console.log("[PASS] receiptOcrNormalizer self-tests succeeded:", normalized);
}
