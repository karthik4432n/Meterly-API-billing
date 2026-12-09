'use strict';

const PLANS = {
  starter: {
    id: 'starter',
    name: 'Starter',
    priceInr: 499,
    includedUnits: 10_000,
    overagePerThousandInr: 60,
    rateLimitPerMinute: 120,
    blurb: 'For side projects and early APIs',
  },
  growth: {
    id: 'growth',
    name: 'Growth',
    priceInr: 1_999,
    includedUnits: 100_000,
    overagePerThousandInr: 40,
    rateLimitPerMinute: 600,
    blurb: 'For products with paying customers',
  },
  scale: {
    id: 'scale',
    name: 'Scale',
    priceInr: 7_999,
    includedUnits: 1_000_000,
    overagePerThousandInr: 25,
    rateLimitPerMinute: 3_000,
    blurb: 'For high-volume API platforms',
  },
};

function getPlan(planId) {
  return PLANS[planId] || PLANS.growth;
}

/**
 * Price a billing period.
 * Included units are covered by the flat plan price; anything above that is
 * charged per started block of 1,000 units (the way most API platforms bill).
 */
function calculateInvoice(planId, usedUnits) {
  const plan = getPlan(planId);
  const used = Math.max(0, Math.floor(usedUnits) || 0);
  const overageUnits = Math.max(0, used - plan.includedUnits);
  const overageBlocks = Math.ceil(overageUnits / 1000);
  const overageInr = overageBlocks * plan.overagePerThousandInr;
  const subtotalInr = plan.priceInr + overageInr;
  const gstInr = Math.round(subtotalInr * 0.18);

  return {
    plan: plan.id,
    planName: plan.name,
    usedUnits: used,
    includedUnits: plan.includedUnits,
    remainingUnits: Math.max(0, plan.includedUnits - used),
    overageUnits,
    overageBlocks,
    planPriceInr: plan.priceInr,
    overageInr,
    subtotalInr,
    gstInr,
    totalInr: subtotalInr + gstInr,
    percentUsed: Math.min(100, Math.round((used / plan.includedUnits) * 1000) / 10),
  };
}

module.exports = { PLANS, getPlan, calculateInvoice };
