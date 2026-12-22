import { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin, Search, X } from "lucide-react";
import { useLocation } from "@/context/locationContext";
import { getSellerCities, searchLocations } from "@/services/locationService";

function LocationSelector() {
  const [locationOpen, setLocationOpen] = useState(false);
  const [locationQuery, setLocationQuery] = useState("");
  const [locationResults, setLocationResults] = useState([]);
  const [locationLoading, setLocationLoading] = useState(false);
  const [sellerCities, setSellerCities] = useState(null);

  const { selectedLocation, setSelectedLocation } = useLocation();

  const locationRef = useRef(null);

  useEffect(() => {
    function handleOutsideClick(event) {
      if (locationRef.current && !locationRef.current.contains(event.target)) {
        setLocationOpen(false);
      }
    }

    function handleEscape(event) {
      if (event.key === "Escape") {
        setLocationOpen(false);
      }
    }

    document.addEventListener("pointerdown", handleOutsideClick);
    document.addEventListener("keydown", handleEscape);

    return () => {
      document.removeEventListener("pointerdown", handleOutsideClick);
      document.removeEventListener("keydown", handleEscape);
    };
  }, []);

  useEffect(() => {
    async function loadLocations() {
      const query = locationQuery.trim();

      if (!query) {
        setLocationResults([]);
        return;
      }

      try {
        setLocationLoading(true);

        const data = await searchLocations(query);

        setLocationResults(data);
      } catch (error) {
        console.error("Location search failed:", error);
        setLocationResults([]);
      } finally {
        setLocationLoading(false);
      }
    }

    loadLocations();
  }, [locationQuery]);

  function toggleLocation() {
    setLocationOpen((current) => !current);
    if (sellerCities === null) {
      setSellerCities([]);
      getSellerCities()
        .then((cities) => setSellerCities(Array.isArray(cities) ? cities : []))
        .catch(() => setSellerCities([]));
    }
  }

  function selectLocation(location) {
    const newLocation = location.id === "all" ? null : location;

    setSelectedLocation(newLocation);

    setLocationQuery("");
    setLocationResults([]);
    setLocationOpen(false);
  }

  function selectAllLocations() {
    selectLocation({
      id: "all",
      city: "All locations",
      state: null,
    });
  }

  return (
    <div ref={locationRef} className="relative shrink-0">
      {/* Desktop Location Button */}
      <button
        type="button"
        onClick={toggleLocation}
        className="group hidden h-11 items-center gap-2 rounded-xl px-3 transition-all duration-200 hover:bg-slate-100 md:flex"
      >
        <MapPin className="h-[18px] w-[18px] text-slate-500 transition-colors group-hover:text-slate-800" />

        <div className="max-w-32 text-left leading-tight">
          <p className="text-[11px] font-medium uppercase tracking-wide text-slate-400">
            Shopping Across
          </p>

          <div className="mt-0.5 flex items-center gap-1">
            <span className="truncate text-sm font-semibold text-slate-800">
              {selectedLocation?.city || "All locations"}
            </span>

            <ChevronDown className="h-3.5 w-3.5 shrink-0 text-slate-400" />
          </div>
        </div>
      </button>

      {/* Mobile Location Button */}
      <button
        type="button"
        onClick={toggleLocation}
        aria-label={
          selectedLocation
            ? `Selected location: ${selectedLocation.city}`
            : "All locations"
        }
        className="flex h-10 min-w-9 items-center justify-center gap-1 rounded-xl px-1.5 text-slate-600 transition-colors hover:bg-slate-100 md:hidden"
      >
        <MapPin className="h-[18px] w-[18px] shrink-0" />
        {selectedLocation?.city && (
          <span className="max-w-20 truncate text-xs font-semibold text-slate-800">{selectedLocation.city}</span>
        )}
      </button>

      {/* Location Panel */}
      {locationOpen && (
            <div
              className="
        absolute right-0 top-12 z-50
        w-[calc(100vw-16px)]
        max-w-80
        rounded-xl border border-slate-200
        bg-white p-4 shadow-xl
        sm:top-14 sm:w-80
  "
        >
          <p className="text-sm font-semibold text-slate-900">
            Choose your location
          </p>

          {/* Location Search */}
          <div className="mt-3 flex h-10 items-center rounded-lg border border-slate-200 bg-slate-50 transition-colors focus-within:border-slate-300 focus-within:bg-white">
            <Search className="ml-3 h-4 w-4 shrink-0 text-slate-400" />

            <input
              type="text"
              value={locationQuery}
              onChange={(event) => setLocationQuery(event.target.value)}
              placeholder="Search city or area..."
              className="h-full min-w-0 flex-1 bg-transparent px-2.5 text-base sm:text-sm outline-none placeholder:text-slate-400"
              autoFocus
            />

            {locationQuery && (
              <button
                type="button"
                onClick={() => {
                  setLocationQuery("");
                  setLocationResults([]);
                }}
                aria-label="Clear location search"
                className="mr-2 flex h-5 w-5 shrink-0 cursor-pointer items-center justify-center rounded-full text-slate-400 hover:bg-slate-200/60 hover:text-slate-600"
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </div>

          {/* Current Location
          <button
            type="button"
            onClick={handleCurrentLocation}
            className="mt-3 flex w-full items-center gap-3 rounded-lg border border-slate-200 px-3 py-3 text-left transition-colors hover:bg-slate-50"
          >
            <MapPin className="h-5 w-5 shrink-0 text-slate-600" />

            <div className="min-w-0">
              <p className="text-sm font-medium text-slate-800">
                Use my current location
              </p>

              <p className="mt-0.5 text-xs text-slate-400">
                Allow location access
              </p>
            </div>
          </button> */}

          {/* All Locations */}
          <button
            type="button"
            onClick={selectAllLocations}
            className="mt-2 w-full rounded-lg px-3 py-2 text-left text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50"
          >
            All locations
          </button>

          {/* Cities with sellers, before the shopper types */}
          {!locationQuery && sellerCities?.length > 0 && (
            <div className="mt-2 border-t border-slate-100 pt-2">
              <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Cities with sellers
              </p>
              {sellerCities.map((location) => (
                <button
                  key={location.id}
                  type="button"
                  onClick={() => selectLocation(location)}
                  className={`mt-1 w-full rounded-lg px-3 py-2 text-left text-sm font-medium transition-colors hover:bg-slate-50 ${
                    selectedLocation?.city === location.city ? "bg-orange-50 text-orange-800" : "text-slate-700"
                  }`}
                >
                  {location.city}
                  {location.state && <span className="ml-1.5 text-xs font-normal text-slate-400">{location.state}</span>}
                </button>
              ))}
            </div>
          )}

          {/* Search Results */}
          {locationQuery && (
            <div className="mt-3">
              <p className="px-2 text-xs font-semibold uppercase tracking-wide text-slate-400">
                Search results
              </p>

              {locationLoading && (
                <p className="px-2 py-3 text-sm text-slate-400">Searching...</p>
              )}

              {!locationLoading && locationResults.length === 0 && (
                <p className="px-2 py-3 text-sm text-slate-400">
                  No locations found.
                </p>
              )}

              {!locationLoading &&
                locationResults.map((location) => (
                  <button
                    key={location.id}
                    type="button"
                    onClick={() => selectLocation(location)}
                    className="mt-1 w-full rounded-lg px-3 py-2 text-left transition-colors hover:bg-slate-50"
                  >
                    <p className="truncate text-sm font-medium text-slate-700">
                      {location.city}
                    </p>

                    <p className="mt-0.5 truncate text-xs text-slate-400">
                      {location.state}
                    </p>
                  </button>
                ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}

export default LocationSelector;
