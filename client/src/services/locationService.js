async function searchLocations(query) {
  const params = new URLSearchParams();

  params.set("q", query);

  const response = await fetch(
    `/api/searchLocations?${params.toString()}`
  );

  if (!response.ok) {
    throw new Error("Failed to search locations");
  }

  return response.json();
}

/** Cities that have sellers, shown when the location picker opens. */
async function getSellerCities() {
  const response = await fetch("/api/searchLocations?withSellers=1");
  if (!response.ok) {
    throw new Error("Failed to load cities");
  }
  return response.json();
}

export { searchLocations, getSellerCities };