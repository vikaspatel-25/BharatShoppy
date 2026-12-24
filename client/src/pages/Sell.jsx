import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Check, ClipboardCheck, LoaderCircle, MessageCircle, QrCode, Store, UserCheck } from "lucide-react";
import { formatRupees, planFeatureLines } from "@/lib/vendorItems";

/**
 * "Sell on BharatShopy": what a seller gets, how joining works, and the plans.
 * Plans come from the public plans route, so the page always matches what the admin has set.
 * Every line here describes something the site does today (see M6 in CLAUDE.md).
 */

const STEPS = [
  {
    icon: ClipboardCheck,
    title: "Apply",
    text: "Verify your email, tell us about your store, and add an ID document and two photos of your shop.",
  },
  {
    icon: UserCheck,
    title: "Get approved",
    text: "The BharatShopy team checks your application. Approved stores start on a free 30-day Starter plan.",
  },
  {
    icon: Store,
    title: "Add your items",
    text: "List products, services or farm produce with photos and prices from your phone. Products must be made in India, and each item is checked before customers see it.",
  },
  {
    icon: MessageCircle,
    title: "Get enquiries on WhatsApp",
    text: "Customers find you on BharatShopy and message you on WhatsApp. You deal with them directly.",
  },
];

const BENEFITS = [
  "Your own store page with your address, hours and directions",
  "A QR code and a link to share with customers",
  "Listed in BharatShopy search and categories",
  "Enquiries come straight to your WhatsApp, with no commission",
];

export default function Sell() {
  const [plans, setPlans] = useState([]);
  const [status, setStatus] = useState("loading");

  useEffect(() => {
    let cancelled = false;
    fetch("/api/subscription/plans")
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("plans"))))
      .then((data) => {
        if (cancelled) return;
        setPlans(Array.isArray(data?.plans) ? data.plans : []);
        setStatus("ready");
      })
      .catch(() => {
        if (!cancelled) setStatus("error");
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <div className="bg-white">
      <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14 lg:px-8">
        {/* Intro */}
        <section className="mx-auto max-w-3xl text-center">
          <p className="text-xs font-semibold uppercase tracking-wider text-orange-600">For shops, farmers and service providers</p>
          <h1 className="mt-3 text-3xl font-extrabold tracking-tight text-[#0f2747] sm:text-4xl">
            Sell on BharatShopy
          </h1>
          <p className="mt-4 text-base leading-7 text-slate-600">
            Put your shop, farm or service online and let nearby customers reach you on WhatsApp.
          </p>
          <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
            <Link
              to="/vendor/apply"
              className="inline-flex w-full items-center justify-center rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-700 sm:w-auto"
            >
              Apply to sell
            </Link>
            <Link
              to="/vendor/login"
              className="inline-flex w-full items-center justify-center rounded-xl border border-slate-300 bg-white px-6 py-3 text-sm font-semibold text-slate-800 transition-colors hover:bg-slate-50 sm:w-auto"
            >
              Seller sign in
            </Link>
          </div>
        </section>

        {/* What you get */}
        <section aria-labelledby="benefits" className="mx-auto mt-12 max-w-3xl rounded-2xl border border-slate-200 bg-slate-50 p-6 sm:p-8">
          <h2 id="benefits" className="flex items-center gap-2 text-lg font-bold text-[#0f2747]">
            <QrCode className="h-5 w-5 text-orange-600" aria-hidden="true" /> What you get
          </h2>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2">
            {BENEFITS.map((line) => (
              <li key={line} className="flex gap-2 text-sm leading-6 text-slate-700">
                <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                {line}
              </li>
            ))}
          </ul>
        </section>

        {/* How it works */}
        <section aria-labelledby="how" className="mt-14">
          <h2 id="how" className="text-center text-xl font-bold text-[#0f2747]">How it works</h2>
          <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map(({ icon: Icon, title, text }, i) => (
              <li key={title} className="rounded-2xl border border-slate-200 bg-white p-5">
                <span className="flex h-10 w-10 items-center justify-center rounded-full bg-orange-50 text-orange-700">
                  <Icon className="h-5 w-5" aria-hidden="true" />
                </span>
                <h3 className="mt-3 font-semibold text-slate-900">
                  <span className="text-slate-400">{i + 1}.</span> {title}
                </h3>
                <p className="mt-1.5 text-sm leading-6 text-slate-600">{text}</p>
              </li>
            ))}
          </ol>
        </section>

        {/* Plans */}
        <section aria-labelledby="plans" className="mt-14">
          <h2 id="plans" className="text-center text-xl font-bold text-[#0f2747]">Plans</h2>
          <p className="mx-auto mt-2 max-w-2xl text-center text-sm leading-6 text-slate-600">
            When you need more, request a plan from your seller dashboard. You pay offline, and the BharatShopy team contacts you and then activates it.
          </p>

          {status === "loading" && (
            <div className="flex justify-center py-12">
              <LoaderCircle className="h-6 w-6 animate-spin text-slate-400" aria-label="Loading plans" />
            </div>
          )}
          {status === "error" && (
            <p className="mt-8 text-center text-sm text-slate-500">Plans couldn't be loaded. You'll see them in your seller dashboard after approval.</p>
          )}
          {status === "ready" && plans.length > 0 && (
            <ul className="mt-8 grid gap-4 md:grid-cols-3">
              {plans.map((plan) => {
                const price = Number(plan.discountedPrice) || 0;
                const original = Number(plan.originalPrice) || 0;
                // The free plan is given once on approval; "Free" next to "Free Trial" and "Basic" said the same thing three times.
                const free = price === 0;
                const badge = free ? "Given on approval" : plan.badge;
                const cycle = free ? "for 30 days" : plan.billingCycle?.toLowerCase();
                return (
                  <li key={plan.planId} className="flex flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-xs">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-semibold text-slate-900">{plan.name}</h3>
                      {badge && (
                        <span className="shrink-0 rounded-full bg-orange-50 px-2 py-0.5 text-[11px] font-semibold text-orange-700">{badge}</span>
                      )}
                    </div>
                    <p className="mt-3 flex flex-wrap items-baseline gap-2">
                      <span className="text-3xl font-extrabold text-[#0f2747]">{formatRupees(price)}</span>
                      {original > price && <s className="text-sm text-slate-400">{formatRupees(original)}</s>}
                      {cycle && <span className="text-xs text-slate-500">{cycle}</span>}
                    </p>
                    <ul className="mt-4 space-y-2">
                      {planFeatureLines(plan).map((line) => (
                        <li key={line} className="flex gap-2 text-sm leading-6 text-slate-700">
                          <Check className="mt-1 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          {line}
                        </li>
                      ))}
                    </ul>
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="mt-14 text-center">
          <Link
            to="/vendor/apply"
            className="inline-flex items-center justify-center rounded-xl bg-orange-600 px-6 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-orange-700"
          >
            Apply to sell
          </Link>
          <p className="mt-3 text-xs text-slate-500">
            By applying you agree to the <Link to="/terms" className="underline hover:text-slate-800">Terms &amp; Services</Link>.
          </p>
        </section>
      </main>
    </div>
  );
}
