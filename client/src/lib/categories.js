/**
 * Default product and service categories for BharatShopy.
 * Live categories are fetched from GET /api/categories and fall back to these defaults.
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

export const SERVICE_CATEGORY_NAMES = [
  "Salon & Beauty (Women)",
  "Men's Salon & Grooming",
  "Spa & Massage",
  "AC & Appliance Repair",
  "Electrician",
  "Plumber",
  "Carpenter",
  "Home & Deep Cleaning",
  "Pest Control",
  "Home Painting & Waterproofing",
  "Packers & Movers",
  "Car & Bike Care",
  "CCTV Camera Installation & Repair",
  "Photocopier Repair",
  "Computer Repair",
  "Solar Installation",
];

export const ALL_CATEGORIES = [...PRODUCT_CATEGORIES, ...SERVICE_CATEGORY_NAMES];
