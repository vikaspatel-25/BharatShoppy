// How an item's price is shown to customers.
// The vendor form saves the selling price as `price.min` and the optional MRP as `price.max`
// (see buildProductPayload in vendorItems.js). `max` is an MRP, never the top of a range.

function rupees(n) {
  return `₹${Number(n).toLocaleString("en-IN")}`;
}

/**
 * @returns {{ price: string|null, mrp: string|null, discount: number|null, unit: string|null }}
 */
export function getPriceInfo(priceObj) {
  const min = priceObj && typeof priceObj === "object" ? priceObj.min : priceObj;
  const max = priceObj && typeof priceObj === "object" ? priceObj.max : null;
  const unit = (priceObj && typeof priceObj === "object" && priceObj.unit) || null;

  const sell = Number(min);
  if (min == null || !Number.isFinite(sell)) return { price: null, mrp: null, discount: null, unit };

  const mrpNum = Number(max);
  const hasMrp = max != null && Number.isFinite(mrpNum) && mrpNum > sell;
  const discount = hasMrp ? Math.round(((mrpNum - sell) / mrpNum) * 100) : null;

  return {
    price: rupees(sell),
    mrp: hasMrp ? rupees(mrpNum) : null,
    discount: discount && discount > 0 ? discount : null,
    unit,
  };
}

/** One line for WhatsApp messages, for example "₹3,000 per hour (MRP ₹6,500)". */
export function getPriceText(priceObj) {
  const { price, mrp, unit } = getPriceInfo(priceObj);
  if (!price) return "Price on request";
  return `${price}${unit ? ` per ${unit}` : ""}${mrp ? ` (MRP ${mrp})` : ""}`;
}
