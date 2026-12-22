/**
 * Entity Types & Metadata definitions for Multi-Tenant BharatShopy profiles:
 * - Shopkeepers (Retail & Boutiques)
 * - Farmers (Organic & Fresh Harvest)
 * - Independent Service Providers (Artisans, Specialists, Technicians)
 */

export const ENTITY_TYPES = {
  shopkeeper: {
    id: "shopkeeper",
    label: "Boutique / Store",
    badgeLabel: "Local Store",
    iconName: "Store",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    description: "Retail boutique or neighborhood shop selling products directly to customers.",
    defaultUnit: "piece",
    ctaLabel: "Shop Products",
    enquiryPrefix: "🛍️ Shop Order Enquiry",
  },
  farmer: {
    id: "farmer",
    label: "Local Organic Farmer",
    badgeLabel: "Direct from Farm",
    iconName: "Sprout",
    badgeClass: "bg-emerald-50 text-emerald-800 border-emerald-200",
    description: "Agricultural producer offering fresh harvest, organic staples, and bulk farm produce.",
    defaultUnit: "kg",
    ctaLabel: "View Fresh Harvest",
    enquiryPrefix: "🌾 Farm Produce Enquiry",
  },
  service_provider: {
    id: "service_provider",
    label: "Independent Specialist",
    badgeLabel: "Services",
    iconName: "Wrench",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
    description: "Independent artisan, tailor, electrician, or technician providing services & bookings.",
    defaultUnit: "service",
    ctaLabel: "Explore Services",
    enquiryPrefix: "🛠️ Service Consultation Enquiry",
  },
};

/**
 * The configs for every kind of seller a store is, in order and without repeats:
 * store.sellerTypes when set (a store can sell products and services), else its entityType.
 * When the store's listed items are passed, a kind the store actually lists is added too, so a
 * store saved as "services" that lists a product also shows a product badge.
 */
export function getStoreEntityConfigs(store, products = []) {
  const types = Array.isArray(store?.sellerTypes) && store.sellerTypes.length > 0
    ? [...store.sellerTypes]
    : [store?.entityType || store?.storeCategory];
  const ids = () => types.map((t) => getEntityConfig(t).id);
  const items = Array.isArray(products) ? products : [];
  if (items.some((p) => p?.listingType === "product") && !ids().some((id) => id === "shopkeeper" || id === "farmer")) types.push("shopkeeper");
  if (items.some((p) => p?.listingType === "service") && !ids().includes("service_provider")) types.push("service_provider");
  const seen = new Set();
  return types.map(getEntityConfig).filter((c) => (seen.has(c.id) ? false : (seen.add(c.id), true)));
}

export function getEntityConfig(entityType) {
  const normalized = (entityType || "").toLowerCase().trim();
  if (ENTITY_TYPES[normalized]) {
    return ENTITY_TYPES[normalized];
  }
  // Inferred mappings
  if (normalized.includes("organic") || normalized.includes("farm") || normalized.includes("grocer")) {
    return ENTITY_TYPES.farmer;
  }
  if (normalized.includes("service") || normalized.includes("repair") || normalized.includes("tailor")) {
    return ENTITY_TYPES.service_provider;
  }
  return ENTITY_TYPES.shopkeeper;
}
