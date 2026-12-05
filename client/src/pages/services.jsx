import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { LoaderCircle, Wrench, Sparkles, Zap, Droplets, Hammer, ShieldCheck, Bug, Paintbrush, Truck, Car, Camera, Printer, Laptop, Sun } from "lucide-react";
import ProductCard from "@/components/productCard";
import { getProducts } from "@/services/productService";
import { SERVICE_CATEGORIES } from "@/lib/categories";
import { useLocation } from "@/context/locationContext";

const ICON_MAP = {
  "salon-women": Sparkles,
  "salon-men": Sparkles,
  "spa-massage": Sparkles,
  "ac-appliance": Wrench,
  electrician: Zap,
  plumber: Droplets,
  carpenter: Hammer,
  "home-cleaning": ShieldCheck,
  "pest-control": Bug,
  painting: Paintbrush,
  "packers-movers": Truck,
  "car-bike-care": Car,
  cctv: Camera,
  photocopier: Printer,
  "computer-repair": Laptop,
  "solar-installation": Sun,
};

export function ServiceCategoryGrid({ selectedCategory, onSelect }) {
  return (
    <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4 lg:grid-cols-6">
      {SERVICE_CATEGORIES.map((cat) => {
        const Icon = ICON_MAP[cat.id] || Wrench;
        const active = selectedCategory === cat.name;
        return (
          <button
            key={cat.id}
            type="button"
            onClick={() => onSelect(active ? null : cat.name)}
            className={`flex cursor-pointer flex-col items-start gap-2 rounded-xl border p-3 text-left transition-all ${
              active
                ? "border-slate-900 bg-slate-900 text-white shadow-sm"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <span
              className={`flex h-8 w-8 items-center justify-center rounded-lg ${
                active ? "bg-white/15 text-white" : "bg-orange-50 text-orange-600"
              }`}
            >
              <Icon className="h-4 w-4" strokeWidth={1.8} />
            </span>
            <span className="text-xs font-semibold leading-snug">{cat.name}</span>
          </button>
        );
      })}
    </div>
  );
}

export default function Services() {
  const { selectedLocation } = useLocation();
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

        <ServiceCategoryGrid selectedCategory={selectedCategory} onSelect={setSelectedCategory} />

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
          <span>&copy; {new Date().getFullYear()} BharatShopy</span>
          <Link to="/" className="hover:text-slate-800 hover:underline">Marketplace</Link>
          <Link to="/vendor/apply" className="hover:text-slate-800 hover:underline">Sell on BharatShopy</Link>
          <Link to="/terms" className="hover:text-slate-800 hover:underline">Terms &amp; Services</Link>
        </div>
      </footer>
    </div>
  );
}
