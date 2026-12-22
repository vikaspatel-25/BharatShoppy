import mongoose from "mongoose";

// Cities where stores are listed. A seller's town may be missing from the fixed city list,
// and a shopper there must still be able to choose it.
async function getStoreCities() {
  try {
    const rows = await mongoose.connection.db
      .collection("stores")
      .aggregate([
        { $match: { isActive: { $ne: false }, city: { $type: "string", $ne: "" } } },
        { $group: { _id: { $toLower: { $trim: { input: "$city" } } }, city: { $first: { $trim: { input: "$city" } } }, state: { $first: "$address.state" }, stores: { $sum: 1 } } },
        { $sort: { stores: -1, city: 1 } },
        { $limit: 50 },
      ])
      .toArray();
    return rows.map((r) => ({
      id: `city_${r._id.replace(/[^a-z0-9]+/g, "-")}`,
      city: r.city,
      state: typeof r.state === "string" && r.state.trim() ? r.state.trim() : null,
      displayName: typeof r.state === "string" && r.state.trim() ? `${r.city}, ${r.state.trim()}` : r.city,
      hasSellers: true,
    }));
  } catch (error) {
    console.error("Store city lookup failed:", error.message);
    return [];
  }
}

async function searchLocations(req, res) {
  const query = typeof req.query.q === "string" ? req.query.q.trim().toLowerCase() : "";

  if (!query) {
    // With ?withSellers=1 an empty search lists the cities that have sellers, for the location picker.
    if (req.query.withSellers === "1") {
      return res.json((await getStoreCities()).slice(0, 8));
    }
    return res.json([]);
  }

  const locations = mongoose.connection.db.collection("locations");
  const locationsData = await locations.find({}).toArray();
  const storeCities = await getStoreCities();

  const sellerCities = new Set(storeCities.map((c) => c.city.toLowerCase()));
  const listed = new Set(locationsData.map((l) => l.city?.toLowerCase()).filter(Boolean));
  const all = [
    ...locationsData.map((l) => (sellerCities.has(l.city?.toLowerCase()) ? { ...l, hasSellers: true } : l)),
    ...storeCities.filter((c) => !listed.has(c.city.toLowerCase())),
  ];

  const results = all
    .filter((location) => {
      return (
        location.city?.toLowerCase().includes(query) ||
        location.state?.toLowerCase().includes(query) ||
        location.displayName?.toLowerCase().includes(query)
      );
    })
    .sort((a, b) => {
      // Cities with sellers come first among equally good matches.
      return getRelevanceScore(b, query) + (b.hasSellers ? 30 : 0) - (getRelevanceScore(a, query) + (a.hasSellers ? 30 : 0));
    })
    .slice(0, 6);

  return res.json(results);
}

function getRelevanceScore(location, query) {
  const city = location.city?.toLowerCase() || "";
  const state = location.state?.toLowerCase() || "";
  const displayName = location.displayName?.toLowerCase() || "";

  let score = 0;

  // Exact city match
  if (city === query) {
    score += 100;
  }

  // City starts with the query
  if (city.startsWith(query)) {
    score += 80;
  }

  // Query appears somewhere in city
  if (city.includes(query)) {
    score += 60;
  }

  // Exact state match
  if (state === query) {
    score += 40;
  }

  // Query appears in state
  if (state.includes(query)) {
    score += 20;
  }

  // Query appears in display name
  if (displayName.includes(query)) {
    score += 10;
  }

  return score;
}

export { searchLocations, getRelevanceScore };