import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";

const SWIPE_PX = 40;

function prefersReducedMotion() {
  return typeof window !== "undefined" && Boolean(window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
}

/**
 * The slim banner strip at the top of the home page. Each banner stays for the seconds the
 * admin set, then slides to the next. It waits while someone points at it or tabs into it,
 * has a pause button, and doesn't move by itself for people who ask for less motion.
 * Shows nothing when no banner is live or they can't be loaded.
 */
export default function HomeBanners() {
  const [banners, setBanners] = useState([]);
  const [index, setIndex] = useState(0);
  const [paused, setPaused] = useState(prefersReducedMotion);
  const [held, setHeld] = useState(false);
  const touchX = useRef(null);
  const swiped = useRef(false);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/banners")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!cancelled && Array.isArray(data?.banners)) setBanners(data.banners);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
  }, []);

  const count = banners.length;
  const seconds = banners[index]?.durationSeconds || 5;

  useEffect(() => {
    if (count < 2 || paused || held) return undefined;
    const t = setTimeout(() => setIndex((i) => (i + 1) % count), seconds * 1000);
    return () => clearTimeout(t);
  }, [count, index, paused, held, seconds]);

  if (count === 0) return null;

  const go = (by) => setIndex((i) => (i + by + count) % count);

  const dropBanner = (id) => {
    setBanners((list) => list.filter((b) => b._id !== id));
    setIndex(0);
  };

  return (
    <section
      aria-roledescription="carousel"
      aria-label="Offers and announcements"
      className="group relative mb-4 overflow-hidden rounded-2xl border border-slate-200 bg-slate-100"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocus={(e) => e.target.matches(":focus-visible") && setHeld(true)}
      onBlur={() => setHeld(false)}
      onTouchStart={(e) => {
        touchX.current = e.touches[0].clientX;
        swiped.current = false;
      }}
      onTouchEnd={(e) => {
        if (touchX.current === null) return;
        const dx = e.changedTouches[0].clientX - touchX.current;
        touchX.current = null;
        if (count > 1 && Math.abs(dx) > SWIPE_PX) {
          swiped.current = true;
          go(dx < 0 ? 1 : -1);
        }
      }}
      onClickCapture={(e) => {
        // A swipe that ends on a banner shouldn't also open it
        if (swiped.current) {
          e.preventDefault();
          e.stopPropagation();
          swiped.current = false;
        }
      }}
    >
      <div className="flex transition-transform duration-500 ease-out motion-reduce:transition-none" style={{ transform: `translateX(-${index * 100}%)` }}>
        {banners.map((b, i) => {
          const picture = (
            <picture>
              {b.mobileImageUrl && <source media="(max-width: 639px)" srcSet={b.mobileImageUrl} />}
              <img
                src={b.imageUrl}
                alt={b.title}
                loading={i === 0 ? "eager" : "lazy"}
                draggable={false}
                onError={() => dropBanner(b._id)}
                className="aspect-[3/1] w-full object-cover sm:aspect-[6/1]"
              />
            </picture>
          );
          return (
            <div key={b._id} className="w-full shrink-0" role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`} inert={i !== index}>
              {b.href ? (
                <Link to={b.href} className="block focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-blue-600">
                  {picture}
                </Link>
              ) : (
                picture
              )}
            </div>
          );
        })}
      </div>

      {count > 1 && (
        <>
          <ArrowButton side="left" label="Previous banner" onClick={() => go(-1)} />
          <ArrowButton side="right" label="Next banner" onClick={() => go(1)} />
          <div className="absolute bottom-1.5 left-1/2 flex -translate-x-1/2 items-center gap-1 rounded-full bg-black/45 px-1.5">
            {banners.map((b, i) => (
              <button key={b._id} type="button" onClick={() => setIndex(i)} aria-label={`Show banner ${i + 1}`} aria-current={i === index ? "true" : undefined} className="flex h-6 cursor-pointer items-center px-1">
                <span className={`block h-1.5 rounded-full transition-all ${i === index ? "w-4 bg-white" : "w-1.5 bg-white/60"}`} />
              </button>
            ))}
            <button type="button" onClick={() => setPaused((p) => !p)} aria-label={paused ? "Play banners" : "Pause banners"} className="flex h-6 w-6 cursor-pointer items-center justify-center text-white">
              {paused ? <Play size={12} aria-hidden="true" /> : <Pause size={12} aria-hidden="true" />}
            </button>
          </div>
        </>
      )}
    </section>
  );
}

function ArrowButton({ side, label, onClick }) {
  const Icon = side === "left" ? ChevronLeft : ChevronRight;
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      className={`absolute top-1/2 hidden size-9 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full bg-white/90 text-slate-800 opacity-0 shadow transition-opacity group-hover:opacity-100 focus-visible:opacity-100 sm:flex ${side === "left" ? "left-3" : "right-3"}`}
    >
      <Icon size={20} aria-hidden="true" />
    </button>
  );
}
