import { TERMS_AND_CONDITIONS } from "@/data/termsData";
import { getMarketplaceUrl, getTenantSubdomain } from "@/lib/domainUtils";

export default function Terms() {
  // The marketplace header already links home. On a store subdomain there is no header,
  // so the page shows the logo, linking to the marketplace.
  const onStoreSite = Boolean(getTenantSubdomain());
  return (
    <div className="min-h-screen bg-stone-50">
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 lg:px-8">
        {onStoreSite && (
          <a href={getMarketplaceUrl("/")} className="mb-6 block w-fit" aria-label="BharatShopy marketplace">
            <img src="/brand/bharatshopy-wordmark.png" alt="" width="166" height="36" className="h-9 w-auto" />
          </a>
        )}

        <header className="max-w-3xl">
          <p className="text-xs font-semibold uppercase tracking-wider text-brand-700">Legal</p>
          <h1 className="mt-2 text-3xl font-extrabold text-stone-900 sm:text-4xl">
            Terms &amp; Services Policy
          </h1>
          <p className="mt-3 text-base text-stone-600">
            For third-party sellers, farmers, and service providers on BharatShopy.
          </p>
          <p className="mt-2 text-sm text-stone-500">Effective December 2026</p>
        </header>

        <div className="mt-10 grid gap-10 lg:grid-cols-[240px_1fr]">
          <nav aria-label="On this page" className="hidden lg:block">
            <div className="sticky top-24">
              <p className="text-xs font-semibold uppercase tracking-wide text-stone-500">On this page</p>
              <ol className="mt-3 space-y-1.5 text-sm">
                {TERMS_AND_CONDITIONS.map((c) => (
                  <li key={c.id}>
                    <a href={`#clause-${c.id}`} className="block text-stone-600 hover:text-stone-900">
                      {c.title}
                    </a>
                  </li>
                ))}
              </ol>
            </div>
          </nav>

          <article className="space-y-6 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-10">
            {TERMS_AND_CONDITIONS.map((c) => (
              <section key={c.id} id={`clause-${c.id}`} className="scroll-mt-24 space-y-3 border-b border-stone-100 pb-6 last:border-b-0 last:pb-0">
                <h2 className="text-lg font-bold text-stone-900">{c.title}</h2>
                {(c.paragraphs || []).map((p, idx) => (
                  <p key={idx} className="text-sm leading-relaxed text-stone-700">
                    {p}
                  </p>
                ))}
                {c.bulletTitle && <p className="text-sm font-semibold text-stone-800">{c.bulletTitle}</p>}
                {c.bullets && (
                  <ul className="list-disc space-y-1.5 pl-5 text-sm text-stone-700">
                    {c.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
                {c.contactInfo && (
                  <div className="rounded-lg bg-stone-50 p-4 text-sm text-stone-700">
                    <strong>{c.contactInfo.title}:</strong>{" "}
                    <a href={`mailto:${c.contactInfo.email}`} className="font-medium text-brand-700 hover:underline">
                      {c.contactInfo.email}
                    </a>
                    {c.contactInfo.subject && <div className="mt-1 text-xs text-stone-500">Subject line: {c.contactInfo.subject}</div>}
                  </div>
                )}
              </section>
            ))}
          </article>
        </div>
      </main>
    </div>
  );
}
