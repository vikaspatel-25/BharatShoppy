import { useNavigate, Link } from "react-router-dom";
import { Store, Wrench } from "lucide-react";
import LocationSelector from "./locationSelector";
import GlobalSearch from "./globalSearch";

function Header() {
  const navigate = useNavigate();

  function goHome() {
    navigate("/");
  }

  return (
    <header className="sticky top-0 z-50 w-full border-b border-slate-200/80 bg-white/95 shadow-xs backdrop-blur-md">
      {/* Phones: logo and buttons on the first row, search on its own full-width row. Larger screens: one row. */}
      <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-2 px-3 sm:h-[72px] sm:flex-nowrap sm:gap-3.5 sm:px-6 lg:px-8">
        {/* Logo with the tagline, shown in full on every screen size */}
        <button
          type="button"
          onClick={goHome}
          className="order-1 flex h-14 shrink-0 cursor-pointer items-center transition-opacity hover:opacity-90 sm:h-full"
          aria-label="BharatShopy home"
        >
          <img
            src="/brand/bharatshopy-logo.png"
            alt="BharatShopy: Only for Make in India"
            width="578"
            height="160"
            fetchPriority="high"
            className="h-11 w-auto object-contain sm:h-12 lg:h-14"
          />
        </button>

        {/* Global Search */}
        <div className="order-3 flex w-full min-w-0 pb-2.5 sm:order-2 sm:w-auto sm:flex-1 sm:pb-0">
          <GlobalSearch />
        </div>

        {/* Location */}
        <div className="order-2 ml-auto sm:order-3 sm:ml-0">
          <LocationSelector />
        </div>

        {/* Quick Nav: Services and the seller sign-in. The admin panel is not linked from the public site. */}
        <div className="order-2 flex shrink-0 items-center gap-1.5 sm:order-4 sm:border-l sm:border-slate-200 sm:pl-1">
          <Link
            to="/services"
            className="hidden sm:inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-stone-200 text-stone-700 hover:text-stone-900 hover:bg-stone-50 text-xs font-semibold transition"
          >
            <Wrench className="w-3.5 h-3.5 text-orange-600" />
            <span>Services</span>
          </Link>
          {/* Shown on every screen size: most sellers browse on a phone. Icon only on small screens. */}
          <Link
            to="/sell"
            aria-label="For sellers: sell on BharatShopy"
            className="inline-flex items-center gap-1.5 p-2 sm:px-3 sm:py-1.5 rounded-xl border border-stone-200 text-stone-700 hover:text-stone-900 hover:bg-stone-50 text-xs font-semibold transition"
          >
            <Store className="w-4 h-4 sm:w-3.5 sm:h-3.5 text-orange-600" aria-hidden="true" />
            <span className="hidden sm:inline">For sellers</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

export default Header;