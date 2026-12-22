import { useEffect } from "react";
import { Link } from "react-router-dom";
import { SearchX } from "lucide-react";

/** Shown for any address the marketplace doesn't have. */
export default function NotFound() {
  useEffect(() => {
    document.title = "Page not found | BharatShopy";
  }, []);

  return (
    <main className="mx-auto flex min-h-[60vh] max-w-lg flex-col items-center justify-center px-4 py-16 text-center">
      <span className="flex size-14 items-center justify-center rounded-full bg-slate-100 text-slate-500">
        <SearchX className="size-7" aria-hidden="true" />
      </span>
      <h1 className="mt-5 text-2xl font-bold tracking-tight text-slate-900">Page not found</h1>
      <p className="mt-2 text-sm text-slate-500">This link may be old or mistyped.</p>
      <Link
        to="/"
        className="mt-6 inline-flex items-center rounded-xl bg-[#0f2747] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#16345e]"
      >
        Go to the marketplace
      </Link>
    </main>
  );
}
