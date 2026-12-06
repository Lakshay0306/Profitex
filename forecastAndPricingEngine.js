/**
 * @module forecastAndPricingEngine
 * @author Dishant Singla
 * @description Deterministic Demand Forecasting, Dynamic Pricing Elasticity
 * Algorithms & Input Security Sanitization for NexaVentory.
 */

/**
 * Sanitizes string inputs to mitigate XSS and MongoDB NoSQL operator injection.
 * @param {string} input
 * @returns {string}
 */
function sanitizeQueryInput(input) {
  if (typeof input !== "string") return "";
  return input
    .replace(/[<>$]/g, "")
    .replace(/\.\./g, "")
    .trim()
    .slice(0, 200);
}

/**
 * Computes deterministic demand reorder recommendations based on stock levels
 * and historical sales velocity.
 * @param {Array<{ name: string, quantity: number }>} products
 * @param {Record<string, number>} salesVolume
 * @returns {Array<{ productName: string, reason: string, recommendedOrder: number }>}
 */
function calculateDemandForecast(products = [], salesVolume = {}) {
  return products
    .map((product) => {
      const sold = salesVolume[product.name] || 0;
      const stock = Number(product.quantity) || 0;
      const riskScore = sold * 2 - stock;
      return { product, sold, stock, riskScore };
    })
    .filter((item) => item.stock <= 5 || item.sold > item.stock)
    .sort((a, b) => b.riskScore - a.riskScore)
    .slice(0, 5)
    .map(({ product, sold, stock }) => ({
      productName: product.name,
      reason:
        stock <= 5
          ? `Critical buffer alert (${stock} left, ${sold} sold recently)`
          : `High demand velocity (${sold} units sold vs ${stock} in stock)`,
      recommendedOrder: Math.max(15, sold * 2 - stock)
    }));
}

/**
 * Computes dynamic pricing adjustments (+5% on high-velocity SKUs, -5% on stagnant SKUs).
 * @param {Array<{ name: string, price: number }>} products
 * @param {Record<string, number>} salesVolume
 * @returns {Array<{ productName: string, currentPrice: number, recommendedPrice: number, reason: string }>}
 */
function calculateDynamicPricing(products = [], salesVolume = {}) {
  const recommendations = [];
  for (const product of products) {
    const sold = salesVolume[product.name] || 0;
    const currentPrice = Number(product.price) || 0;
    if (currentPrice <= 0) continue;

    if (sold >= 5) {
      recommendations.push({
        productName: product.name,
        currentPrice,
        recommendedPrice: Math.round(currentPrice * 1.05),
        reason: `High sales velocity (${sold} sold) — +5% margin optimization`
      });
    } else if (sold === 0) {
      recommendations.push({
        productName: product.name,
        currentPrice,
        recommendedPrice: Math.max(1, Math.round(currentPrice * 0.95)),
        reason: "Zero recent sales — 5% promotional discount suggested"
      });
    }
  }
  return recommendations.slice(0, 5);
}

module.exports = {
  sanitizeQueryInput,
  calculateDemandForecast,
  calculateDynamicPricing
};

if (require.main === module) {
  const assert = require("assert");
  assert.strictEqual(sanitizeQueryInput("<script>$ne</script>"), "scriptne/script");

  const sampleProducts = [
    { name: "Wireless Mouse", quantity: 3, price: 800 },
    { name: "Mechanical Keyboard", quantity: 20, price: 2500 }
  ];
  const sampleSales = { "Wireless Mouse": 12, "Mechanical Keyboard": 0 };

  const forecast = calculateDemandForecast(sampleProducts, sampleSales);
  assert.strictEqual(forecast[0].productName, "Wireless Mouse");
  assert.strictEqual(forecast[0].recommendedOrder, 21);

  const pricing = calculateDynamicPricing(sampleProducts, sampleSales);
  assert.strictEqual(pricing[0].recommendedPrice, 840);
  assert.strictEqual(pricing[1].recommendedPrice, 2375);

  console.log("[PASS] forecastAndPricingEngine self-tests succeeded.");
}
