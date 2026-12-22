const SERVICE_ONLY_UNITS = ["hour", "service", "visit", "consultation", "job"];

export function buildEnquiryMessage(store, cart, userNote = "") {
  if (!store || !cart || cart.length === 0) return "";

  const getItemListingType = (product) => {
    if (product?.listingType === "service") return "service";
    if (product?.listingType === "product") return "product";
    return store.entityType === "service_provider" ? "service" : "product";
  };

  const hasServices = cart.some((item) => getItemListingType(item.product) === "service");
  const hasProducts = cart.some((item) => getItemListingType(item.product) === "product");

  const storeLocation = [store.address?.area, store.city]
    .filter(Boolean)
    .join(", ");

  let headerBanner = "🛍️ *NEW PRODUCT INQUIRY VIA BHARATSHOPY*";
  let greetingIntro = `Hello ${store.storeName}, I would like to inquire about the following ${cart.length} item(s) from your shop on BharatShopy:`;

  if (hasServices && hasProducts) {
    headerBanner = "🛍️ *NEW PRODUCT & SERVICE INQUIRY VIA BHARATSHOPY*";
    greetingIntro = `Hello ${store.storeName}, I would like to inquire about the following product(s) and service(s) from your store on BharatShopy:`;
  } else if (hasServices && !hasProducts) {
    headerBanner = "🛠️ *NEW SERVICE INQUIRY VIA BHARATSHOPY*";
    greetingIntro = `Hello ${store.storeName}, I would like to inquire about booking/consultation for the following service(s) on BharatShopy:`;
  } else if (store.entityType === "farmer") {
    headerBanner = "🌾 *NEW FARM PRODUCE INQUIRY VIA BHARATSHOPY*";
    greetingIntro = `Hello ${store.storeName}, I would like to inquire about purchasing fresh harvest/produce from your farm via BharatShopy:`;
  }

  const lines = [
    headerBanner,
    `🏪 *Store:* ${store.storeName}`,
    storeLocation ? `📍 *Location:* ${storeLocation}` : "",
    "",
    greetingIntro,
    "──────────────────────────",
  ];

  let totalEst = 0;
  let totalUnits = 0;

  cart.forEach((item, index) => {
    const p = item.product;
    const qty = item.quantity;
    const minPrice = p.price?.min || p.price || 0;
    const itemType = getItemListingType(p);
    const fallbackUnit = itemType === "service" ? "service" : store.entityType === "farmer" ? "kg" : "piece";
    const savedUnit = p.price?.unit || p.unit || fallbackUnit;
    // A product saved with a service-only unit ("per hour") uses the product fallback instead.
    const unit = p?.listingType === "product" && SERVICE_ONLY_UNITS.includes(String(savedUnit).toLowerCase()) ? fallbackUnit : savedUnit;
    const subtotal = (typeof minPrice === "number" ? minPrice : 0) * qty;
    totalEst += subtotal;
    totalUnits += qty;

    const priceText =
      minPrice > 0
        ? `₹${Number(minPrice).toLocaleString("en-IN")}/${unit}`
        : "Price on request";
    const subtotalText =
      minPrice > 0 ? ` [Est. ₹${subtotal.toLocaleString("en-IN")}]` : "";

    lines.push(`${index + 1}️⃣ *${p.productName}*`);
    lines.push(`   • Qty: *${qty} ${unit}*`);
    lines.push(`   • Price: ${priceText}${subtotalText}`);
    if (p.brand) {
      lines.push(`   • Brand: ${p.brand}`);
    }
    if (typeof window !== "undefined" && window.location?.origin && p._id) {
      lines.push(`   • Link: ${window.location.origin}/product/${p._id}`);
    }
    lines.push("");
  });

  lines.push("──────────────────────────");
  lines.push(`📦 *Total Items Count:* ${totalUnits} unit(s)`);
  if (totalEst > 0) {
    lines.push(`💰 *Estimated Total:* ~₹${totalEst.toLocaleString("en-IN")}`);
  }

  if (userNote && userNote.trim()) {
    lines.push("");
    lines.push(`📝 *Customer Request / Note:* "${userNote.trim()}"`);
  }

  lines.push("");
  lines.push("⚡ Sent directly via BharatShopy Storefront");

  return lines.filter((line) => line !== null && line !== undefined).join("\n");
}

/**
 * The message for the "Enquire on WhatsApp" button on one item's page.
 * Says "service" for a service, and includes the item's link so the seller can open it.
 * `priceText` is the price as the page shows it; `pageUrl` is the item's address.
 */
export function buildSingleEnquiryMessage(store, product, { priceText = "", pageUrl = "" } = {}) {
  if (!store || !product) return "";
  const isService =
    product.listingType === "service" ||
    (product.listingType !== "product" && store.entityType === "service_provider");
  const noun = isService ? "service" : "product";
  const lines = [
    `Hello ${store.storeName}, I found this ${noun} on BharatShopy.`,
    "",
    `${isService ? "Service" : "Product"}: ${product.productName}`,
    priceText ? `Price: ${priceText}` : "",
    pageUrl ? `Link: ${pageUrl}` : "",
    "",
    isService
      ? "I'm interested in this service. Please share availability and details."
      : "I'm interested in this product. Please share availability and details.",
  ];
  return lines.filter((line, i) => line !== "" || (i > 0 && lines[i - 1] !== "")).join("\n").trim();
}
