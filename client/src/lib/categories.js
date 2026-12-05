/**
 * Shared product and service categories for BharatShopy marketplace & vendor portal.
 */

export const PRODUCT_CATEGORIES = [
  "Electronics",
  "Apparel & Fashion",
  "Groceries & Organics",
  "Mobiles",
  "Home & Garden",
  "Books & Stationery",
  "Gaming",
  "Furniture & Home Decor",
  "Sports & Outdoors",
  "Computers",
  "Pet Supplies",
  "Gadgets",
  "Jewelry & Watches",
  "Audio",
  "Health & Wellness",
  "Handicrafts & Art",
];

/**
 * Urban Company-inspired service categories plus client-requested additions:
 * CCTV Camera Installation & Repair, Photocopier Repair, Computer Repair, Solar Installation.
 */
export const SERVICE_CATEGORIES = [
  { id: "salon-women", name: "Salon & Beauty (Women)", group: "Personal Care" },
  { id: "salon-men", name: "Men's Salon & Grooming", group: "Personal Care" },
  { id: "spa-massage", name: "Spa & Massage", group: "Personal Care" },
  { id: "ac-appliance", name: "AC & Appliance Repair", group: "Home & Appliance" },
  { id: "electrician", name: "Electrician", group: "Home & Appliance" },
  { id: "plumber", name: "Plumber", group: "Home & Appliance" },
  { id: "carpenter", name: "Carpenter", group: "Home & Appliance" },
  { id: "home-cleaning", name: "Home & Deep Cleaning", group: "Cleaning & Pest" },
  { id: "pest-control", name: "Pest Control", group: "Cleaning & Pest" },
  { id: "painting", name: "Home Painting & Waterproofing", group: "Home Improvement" },
  { id: "packers-movers", name: "Packers & Movers", group: "Shifting & Care" },
  { id: "car-bike-care", name: "Car & Bike Care", group: "Shifting & Care" },
  { id: "cctv", name: "CCTV Camera Installation & Repair", group: "Tech & Security" },
  { id: "photocopier", name: "Photocopier Repair", group: "Tech & Security" },
  { id: "computer-repair", name: "Computer Repair", group: "Tech & Security" },
  { id: "solar-installation", name: "Solar Installation", group: "Tech & Security" },
];

export const SERVICE_CATEGORY_NAMES = SERVICE_CATEGORIES.map((c) => c.name);

export const ALL_CATEGORIES = [...PRODUCT_CATEGORIES, ...SERVICE_CATEGORY_NAMES];
