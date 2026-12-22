import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LoaderCircle, Wrench } from "lucide-react";
import ProductCard from "@/components/productCard";
import { getProducts } from "@/services/productService";
import { useCategories } from "@/hooks/useCategories";
import { useLocation } from "@/context/locationContext";

export function CategoryChips({ categories, selectedCategory, onSelect }) {
  return (
    <div className="mt-4 overflow-x-auto pb-1 scrollbar-none">
      <div className="flex min-w-max gap-2">
        <button
          type="button"
          onClick={() => onSelect(null)}
          className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
            selectedCategory === null
              ? "border-slate-900 bg-slate-900 text-white"
              : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700"
          }`}
        >
          All
        </button>
        {categories.map((category) => (
          <button
            key={category}
            type="button"
            onClick={() => onSelect(selectedCategory === category ? null : category)}
            className={`cursor-pointer rounded-full border px-3.5 py-1.5 text-xs font-medium transition-colors ${
              selectedCategory === category
                ? "border-slate-900 bg-slate-900 text-white"
                : "border-slate-200 bg-white text-slate-500 hover:border-slate-300 hover:text-slate-700"
            }`}
          >
            {category}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function Services() {
  const { selectedLocation } = useLocation();
  const { serviceCategories } = useCategories();
  const [selectedCategory, setSelectedCategory] = useState(null);
  const [services, setServices] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let active = true;
    async function loadServices() {
      try {
        setLoading(true);
        const city = selectedLocation?.city || null;
        const data = await getProducts(1, city, selectedCategory, "service");
        if (active) setServices(data.products || []);
      } catch (err) {
        console.error("Failed to load services:", err);
      } finally {
        if (active) setLoading(false);
      }
    }
    loadServices();
    return () => {
      active = false;
    };
  }, [selectedLocation, selectedCategory]);

  return (
    <div className="min-h-screen bg-white">
      <main className="mx-auto max-w-7xl px-3.5 py-6 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
              Home &amp; Business Services
            </h1>
            <p className="mt-1 text-sm text-slate-500">
              Trusted technicians, home care, CCTV, photocopier, computer &amp; solar specialists
              {selectedLocation?.city ? ` in ${selectedLocation.city}` : ""}.
            </p>
          </div>
          {selectedCategory && (
            <button
              type="button"
              onClick={() => setSelectedCategory(null)}
              className="cursor-pointer rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600 hover:bg-slate-50"
            >
              Clear filter: {selectedCategory}
            </button>
          )}
        </div>

        <CategoryChips
          categories={serviceCategories}
          selectedCategory={selectedCategory}
          onSelect={setSelectedCategory}
        />

        {loading ? (
          <div className="flex min-h-[280px] items-center justify-center">
            <LoaderCircle className="h-7 w-7 animate-spin text-slate-400" strokeWidth={1.8} />
          </div>
        ) : services.length === 0 ? (
          <div className="flex min-h-[280px] flex-col items-center justify-center text-center">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-slate-100">
              <Wrench className="h-5 w-5 text-slate-400" strokeWidth={1.7} />
            </div>
            <h2 className="mt-4 text-sm font-semibold text-slate-800">No services available</h2>
            <p className="mt-1 max-w-sm text-xs leading-5 text-slate-400">
              There are currently no services available
              {selectedCategory ? ` in ${selectedCategory}.` : selectedLocation ? ` in ${selectedLocation.city}.` : "."}
            </p>
          </div>
        ) : (
          <section className="mt-6">
            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 sm:gap-4 md:grid-cols-4 lg:grid-cols-5">
              {services.map((service) => (
                <ProductCard key={service._id} product={service} />
              ))}
            </div>
          </section>
        )}
      </main>
      <footer className="border-t border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-4 px-4">
          <img src="/brand/bharatshopy-logo.png" alt="BharatShopy" width="138" height="38" className="h-[38px] w-auto" loading="lazy" />
          <span>&copy; {new Date().getFullYear()} BharatShopy</span>
          <Link to="/" className="hover:text-slate-800 hover:underline">Marketplace</Link>
          <Link to="/vendor/apply" className="hover:text-slate-800 hover:underline">Sell on BharatShopy</Link>
          <Link to="/terms" className="hover:text-slate-800 hover:underline">Terms &amp; Services</Link>
        </div>
      </footer>
    </div>
  );
}
