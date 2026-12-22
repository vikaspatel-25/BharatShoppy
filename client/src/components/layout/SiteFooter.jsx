import { Link } from "react-router-dom";

/** The one footer for every public page on the marketplace host. Panels and sign-in pages have none. */
export default function SiteFooter() {
  return (
    <footer className="border-t border-slate-200 bg-slate-50 py-6 text-center text-xs text-slate-500">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-center gap-x-4 gap-y-3 px-4">
        <img src="/brand/bharatshopy-logo.png" alt="BharatShopy" width="138" height="38" className="h-[38px] w-auto" loading="lazy" />
        <span>&copy; {new Date().getFullYear()} BharatShopy</span>
        <nav aria-label="Footer" className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
          <Link to="/" className="hover:text-slate-800 hover:underline">Marketplace</Link>
          <Link to="/services" className="hover:text-slate-800 hover:underline">Services</Link>
          <Link to="/sell" className="hover:text-slate-800 hover:underline">Sell on BharatShopy</Link>
          <Link to="/vendor/login" className="hover:text-slate-800 hover:underline">Seller sign in</Link>
          <Link to="/terms" className="hover:text-slate-800 hover:underline">Terms &amp; Services</Link>
        </nav>
      </div>
    </footer>
  );
}
