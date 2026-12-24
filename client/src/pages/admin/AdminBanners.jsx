import { useCallback, useEffect, useRef, useState } from "react";
import { ArrowDown, ArrowUp, CheckCircle2, Edit3, ImagePlus, Images, Loader2, PlusCircle, Power, Save, Trash2 } from "lucide-react";
import { EmptyState, Field, LoadingState, Modal, Notice, PageHeader, SearchInput, StatusBadge, inputClass } from "@/components/panel/ui";
import { ClampedName } from "@/components/admin/adminParts";
import { useToast } from "@/context/ToastContext";
import { adminRequest } from "@/lib/adminApi";
import { isoToIstInput, istInputToIso, moveBanner, toSitePath } from "@/lib/bannerSchedule";
import { formatDisplayDateTime, toMessage } from "@/lib/formatDate";
import { uploadBannerPhoto } from "@/lib/mediaUpload";
import { scrollToTop } from "@/lib/scrollPanel";

const STATUS = {
  live: { tone: "success", label: "Showing now" },
  scheduled: { tone: "info", label: "Scheduled" },
  ended: { tone: "neutral", label: "Ended" },
  off: { tone: "neutral", label: "Switched off" },
};
const LINK_CHOICES = [
  { id: "none", label: "Nothing" },
  { id: "product", label: "A product or service" },
  { id: "store", label: "A store" },
  { id: "page", label: "Another page" },
];

function scheduleText(b) {
  const from = formatDisplayDateTime(b.startsAt);
  const to = formatDisplayDateTime(b.endsAt);
  if (from && to) return `${from} to ${to}`;
  if (from) return `From ${from}`;
  if (to) return `Until ${to}`;
  return "No end date";
}

function opensText(b) {
  if (!b.link || b.link.type === "none") return "Opens nothing";
  return `Opens ${b.linkName || b.link.value}`;
}

export default function AdminBanners() {
  const { toast } = useToast();
  const [banners, setBanners] = useState(null);
  const [max, setMax] = useState(20);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [busy, setBusy] = useState(false);
  const [editing, setEditing] = useState(null); // a banner, or {} for a new one
  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    const r = await adminRequest("/api/admin/banners");
    if (r.ok) {
      setBanners(Array.isArray(r.data.banners) ? r.data.banners : []);
      if (r.data.max) setMax(r.data.max);
      setLoadError("");
    } else {
      setBanners((prev) => prev || []);
      setLoadError(r.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const run = async (url, options, success) => {
    setBusy(true);
    const r = await adminRequest(url, options);
    await load();
    setBusy(false);
    setNotice({ tone: r.ok ? "success" : "error", message: r.ok ? success : r.message });
    if (r.ok) toast.success(success);
    else toast.error(r.message);
    return r.ok;
  };

  const urlFor = (b) => `/api/admin/banners/${encodeURIComponent(b._id)}`;
  const list = banners || [];
  const full = list.length >= max;

  const move = (i, by) => {
    const ids = moveBanner(list.map((b) => b._id), i, by);
    if (ids) run("/api/admin/banners/reorder", { method: "POST", body: { ids } }, "Order saved.");
  };

  return (
    <>
      <PageHeader
        title="Home banners"
        description="The sliding strip at the top of the home page. Banners show in this order."
        actions={
          <button type="button" className="btn btn-primary" disabled={banners === null || full} onClick={() => setEditing({})}>
            <PlusCircle size={16} aria-hidden="true" /> Add banner
          </button>
        }
      />
      {notice && (
        <Notice tone={notice.tone} icon={notice.tone === "success" ? CheckCircle2 : undefined} className="mb-4" onDismiss={() => setNotice(null)}>
          {notice.message}
        </Notice>
      )}
      {loadError && (
        <Notice tone="error" className="mb-4">
          {loadError}
        </Notice>
      )}
      {full && (
        <Notice tone="warn" className="mb-4">
          You have the most banners allowed ({max}). Delete one to add another.
        </Notice>
      )}

      {banners === null ? (
        <LoadingState label="Loading banners…" />
      ) : list.length === 0 ? (
        <EmptyState icon={Images} title="No banners yet" description="The home page shows no banner strip until you add one." />
      ) : (
        <ul className="space-y-3">
          {list.map((b, i) => {
            const status = STATUS[b.status] || STATUS.off;
            return (
              <li key={b._id} className="card p-4">
                <img src={b.image.url} alt="" className="aspect-[8/1] w-full rounded-lg bg-stone-100 object-cover" />
                <div className="mt-3 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <ClampedName className="text-sm font-semibold text-stone-900">{b.title}</ClampedName>
                      <StatusBadge tone={status.tone}>{status.label}</StatusBadge>
                    </div>
                    <p className="mt-1 text-sm break-words text-stone-500">
                      {b.durationSeconds} seconds · {scheduleText(b)} · {opensText(b)}
                    </p>
                    {!b.linkAvailable && (
                      <p className="mt-1 text-sm text-red-800">Not shown to shoppers: the {b.link.type === "store" ? "store" : "item"} it opens isn&apos;t visible. Change the link.</p>
                    )}
                  </div>
                  <div className="flex shrink-0 flex-wrap items-center gap-2">
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy || i === 0} onClick={() => move(i, -1)} aria-label={`Move ${b.title} up`}>
                      <ArrowUp size={15} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm" disabled={busy || i === list.length - 1} onClick={() => move(i, 1)} aria-label={`Move ${b.title} down`}>
                      <ArrowDown size={15} aria-hidden="true" />
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => setEditing(b)} aria-label={`Edit ${b.title}`}>
                      <Edit3 size={15} aria-hidden="true" /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn btn-secondary btn-sm"
                      disabled={busy}
                      onClick={() => run(urlFor(b), { method: "PUT", body: { isActive: !b.isActive } }, b.isActive ? "Banner switched off." : "Banner switched on.")}
                      aria-label={`Switch ${b.isActive ? "off" : "on"} ${b.title}`}
                    >
                      <Power size={15} aria-hidden="true" /> Switch {b.isActive ? "off" : "on"}
                    </button>
                    <button type="button" className="btn btn-ghost btn-sm text-red-700" disabled={busy} onClick={() => setDeleting(b)} aria-label={`Delete ${b.title}`}>
                      <Trash2 size={15} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {editing && (
        <BannerForm
          banner={editing._id ? editing : null}
          onClose={() => setEditing(null)}
          onSaved={async (message) => {
            setEditing(null);
            setNotice({ tone: "success", message });
            toast.success(message);
            await load();
            scrollToTop();
          }}
        />
      )}
      {deleting && (
        <Modal
          title="Delete this banner?"
          subtitle="The banner and its photos are deleted for good. To keep it for later, switch it off instead."
          icon={Trash2}
          busy={busy}
          onClose={() => setDeleting(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDeleting(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                disabled={busy}
                onClick={async () => {
                  await run(urlFor(deleting), { method: "DELETE" }, "Banner deleted.");
                  setDeleting(null);
                }}
              >
                {busy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Delete
              </button>
            </div>
          }
        >
          <p className="text-sm font-medium break-words text-stone-900">{deleting.title}</p>
        </Modal>
      )}
    </>
  );
}

function BannerForm({ banner, onClose, onSaved }) {
  const [title, setTitle] = useState(banner?.title || "");
  const [seconds, setSeconds] = useState(String(banner?.durationSeconds ?? 5));
  const [startsAt, setStartsAt] = useState(isoToIstInput(banner?.startsAt));
  const [endsAt, setEndsAt] = useState(isoToIstInput(banner?.endsAt));
  const [linkType, setLinkType] = useState(banner?.link?.type || "none");
  const [target, setTarget] = useState(
    ["product", "store"].includes(banner?.link?.type) ? { id: banner.link.value, name: banner.linkName || banner.link.value } : null
  );
  const [page, setPage] = useState(banner?.link?.type === "page" ? banner.link.value : "");
  // Each photo is { url, publicId } once stored, or { file, url } while it's only on this device
  const [image, setImage] = useState(banner?.image || null);
  const [mobileImage, setMobileImage] = useState(banner?.mobileImage || null);
  const [error, setError] = useState("");
  const [progress, setProgress] = useState("");

  const saving = progress !== "";

  // Photos upload only after everything else checks out, so a mistake doesn't leave unused files behind.
  // The stored copy is kept in state, so trying again doesn't upload it twice.
  const store = async (photo, setPhoto, label) => {
    if (!photo?.file) return photo;
    const asset = await uploadBannerPhoto(photo.file, { onProgress: ({ percent }) => setProgress(`Uploading ${label}… ${percent}%`) });
    setPhoto(asset);
    return asset;
  };

  const save = async (e) => {
    e.preventDefault();
    const n = Number(seconds);
    const starts = istInputToIso(startsAt);
    const ends = istInputToIso(endsAt);
    const path = toSitePath(page);
    if (!image) return setError("Add a banner photo.");
    if (title.trim().length < 3) return setError("Describe the banner in at least 3 characters.");
    if (!Number.isInteger(n) || n < 2 || n > 60) return setError("Time on screen must be a whole number from 2 to 60 seconds.");
    if (starts && ends && ends <= starts) return setError("The end time must be after the start time.");
    if (["product", "store"].includes(linkType) && !target) return setError(`Choose the ${linkType === "store" ? "store" : "item"} this banner opens.`);
    if (linkType === "page" && !path) return setError("Enter a BharatShopy page, such as /services.");

    setError("");
    setProgress("Saving…");
    try {
      const body = {
        title: title.trim(),
        durationSeconds: n,
        startsAt: starts,
        endsAt: ends,
        link: { type: linkType, value: linkType === "page" ? path : linkType === "none" ? "" : target.id },
        image: await store(image, setImage, "the banner"),
        mobileImage: await store(mobileImage, setMobileImage, "the phone photo"),
      };
      setProgress("Saving…");
      const r = await adminRequest(banner ? `/api/admin/banners/${encodeURIComponent(banner._id)}` : "/api/admin/banners", { method: banner ? "PUT" : "POST", body });
      if (r.ok) await onSaved(banner ? "Banner saved." : "Banner added.");
      else setError(r.message);
    } catch (err) {
      setError(toMessage(err));
    } finally {
      setProgress("");
    }
    return undefined;
  };

  return (
    <Modal
      title={banner ? "Edit banner" : "Add banner"}
      icon={Images}
      size="lg"
      busy={saving}
      onClose={onClose}
      footer={
        <div className="space-y-3">
          {error && <Notice tone="error">{error}</Notice>}
          <div className="flex items-center justify-end gap-2">
            {saving && (
              <span role="status" className="mr-auto text-sm text-stone-600">
                {progress}
              </span>
            )}
            <button type="button" className="btn btn-secondary" disabled={saving} onClick={onClose}>
              Cancel
            </button>
            <button type="submit" form="banner-form" className="btn btn-primary" disabled={saving}>
              {saving ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Save size={16} aria-hidden="true" />} {banner ? "Save changes" : "Add banner"}
            </button>
          </div>
        </div>
      }
    >
      <form id="banner-form" onSubmit={save} noValidate className="space-y-5">
        <PhotoField id="banner-image" label="Banner photo" hint="Best size: 1920 × 240. Anything taller is trimmed to fit." ratio="aspect-[8/1]" photo={image} onChange={setImage} />
        <PhotoField
          id="banner-mobile"
          label="Photo for phones"
          optional
          hint="Best size: 900 × 300. Without it, phones show only the middle third of the banner photo."
          ratio="aspect-[3/1]"
          photo={mobileImage}
          fallback={image}
          onChange={setMobileImage}
        />
        <Field id="banner-title" label="Description" hint="Read aloud to people who can't see the photo. Include any words in it.">
          <input id="banner-title" type="text" maxLength={100} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="For example, Diwali offer on handmade lamps" className={inputClass(false)} />
        </Field>
        <Field id="banner-seconds" label="Seconds on screen" hint="From 2 to 60, before it slides to the next banner.">
          <input id="banner-seconds" type="number" inputMode="numeric" min="2" max="60" step="1" value={seconds} onChange={(e) => setSeconds(e.target.value)} className={inputClass(false, "sm:max-w-40")} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="banner-start" label="Start showing" optional hint="Indian time. Empty means now.">
            <input id="banner-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputClass(false)} />
          </Field>
          <Field id="banner-end" label="Stop showing" optional hint="Indian time. Empty means no end.">
            <input id="banner-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={inputClass(false)} />
          </Field>
        </div>
        <Field id="banner-link" label="When tapped, open">
          <select
            id="banner-link"
            value={linkType}
            onChange={(e) => {
              setLinkType(e.target.value);
              setTarget(null);
            }}
            className={inputClass(false)}
          >
            {LINK_CHOICES.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
        {(linkType === "product" || linkType === "store") && <TargetPicker key={linkType} type={linkType} target={target} onPick={setTarget} />}
        {linkType === "page" && (
          <Field id="banner-page" label="Page" hint="Paste a BharatShopy link, or type a path such as /services.">
            <input id="banner-page" type="text" value={page} onChange={(e) => setPage(e.target.value)} className={inputClass(false)} />
          </Field>
        )}
      </form>
    </Modal>
  );
}

/** Photo chooser with a preview cropped exactly as the home page will show it. */
function PhotoField({ id, label, optional = false, hint, ratio, photo, fallback, onChange }) {
  const inputRef = useRef(null);
  const url = photo?.url;

  // Free the device preview once it's replaced or the form closes
  useEffect(() => () => {
    if (url?.startsWith("blob:")) URL.revokeObjectURL(url);
  }, [url]);

  const shown = url || fallback?.url;
  return (
    <Field id={id} label={label} optional={optional} hint={hint}>
      {shown && <img src={shown} alt={`${label} preview`} className={`mb-2 w-full rounded-lg border border-stone-200 object-cover ${ratio} ${url ? "" : "opacity-60"}`} />}
      <input
        ref={inputRef}
        id={id}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        className="sr-only"
        tabIndex={-1}
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onChange({ file, url: URL.createObjectURL(file) });
          e.target.value = "";
        }}
      />
      <div className="flex gap-2">
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => inputRef.current?.click()}>
          <ImagePlus size={15} aria-hidden="true" /> {photo ? "Change photo" : "Choose photo"}
        </button>
        {optional && photo && (
          <button type="button" className="btn btn-ghost btn-sm text-red-700" onClick={() => onChange(null)}>
            Remove
          </button>
        )}
      </div>
    </Field>
  );
}

/** Search for the item or store a banner opens. */
function TargetPicker({ type, target, onPick }) {
  const [search, setSearch] = useState("");
  const [rows, setRows] = useState(null);
  const [error, setError] = useState("");
  const noun = type === "store" ? "store" : "item";

  useEffect(() => {
    let cancelled = false;
    const t = setTimeout(async () => {
      const q = encodeURIComponent(search.trim());
      const r = await adminRequest(type === "store" ? `/api/admin/vendors?limit=8&search=${q}` : `/api/admin/listings?state=visible&limit=8&search=${q}`);
      if (cancelled) return;
      setError(r.ok ? "" : r.message);
      setRows(
        type === "store"
          ? (r.data.vendors || []).map((s) => ({ id: s.storeId, name: s.storeName, detail: s.city }))
          : (r.data.listings || []).map((p) => ({ id: p.productId, name: p.productName, detail: p.storeName }))
      );
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [search, type]);

  if (target) {
    return (
      <div className="flex items-center justify-between gap-3 rounded-lg border border-stone-200 px-3 py-2.5">
        <ClampedName className="text-sm font-medium text-stone-900">{target.name}</ClampedName>
        <button type="button" className="btn btn-secondary btn-sm" onClick={() => onPick(null)}>
          Change
        </button>
      </div>
    );
  }
  return (
    <div>
      <SearchInput id="banner-target" label={`Search for the ${noun}`} value={search} onChange={(e) => setSearch(e.target.value)} placeholder={type === "store" ? "Search stores" : "Search items by name or store"} />
      {error && <p className="field-error">{error}</p>}
      {rows === null ? (
        <p className="mt-2 text-sm text-stone-500">Loading…</p>
      ) : rows.length === 0 ? (
        !error && <p className="mt-2 text-sm text-stone-500">No {noun} matches.</p>
      ) : (
        <ul className="mt-2 max-h-56 divide-y divide-stone-100 overflow-y-auto rounded-lg border border-stone-200">
          {rows.map((r) => (
            <li key={r.id}>
              <button type="button" className="w-full cursor-pointer px-3 py-2 text-left hover:bg-stone-50" onClick={() => onPick({ id: r.id, name: r.name })}>
                <span className="block text-sm font-medium break-words text-stone-900">{r.name}</span>
                {r.detail && <span className="block text-xs text-stone-500">{r.detail}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
