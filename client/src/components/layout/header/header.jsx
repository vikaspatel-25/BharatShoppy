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
      <div className="mx-auto flex h-16 max-w-7xl items-center gap-2 px-3 sm:gap-3.5 sm:px-6 lg:px-8">
        {/* Logo */}
        <button
          type="button"
          onClick={goHome}
          className="flex h-full shrink-0 cursor-pointer items-center transition-opacity hover:opacity-90 sm:w-44"
          aria-label="BharatShopy Home"
        >
          {/* Mobile Logo: cart mark */}
          <img src="/brand/bharatshopy-mark.png" alt="" width="40" height="40" className="h-10 w-10 object-contain sm:hidden" />

          {/* Desktop Logo: full wordmark */}
          <img src="/brand/bharatshopy-wordmark.png" alt="" width="176" height="38" className="hidden h-[38px] w-auto max-w-full object-contain sm:block" />
        </button>

       

        {/* Global Search */}
        <GlobalSearch />

        {/* Location */}
        <LocationSelector />

        {/* Quick Nav: Services and the seller sign-in. The admin panel is not linked from the public site. */}
        <div className="flex items-center gap-1.5 shrink-0 sm:pl-1 sm:border-l sm:border-slate-200">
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