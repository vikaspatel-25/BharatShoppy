import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { Check, CheckCircle2, Eye, EyeOff, Loader2, Package, RotateCcw, Trash2, X } from "lucide-react";
import { DetailList, EmptyState, Field, FilterTabs, LoadingState, Modal, Notice, PageHeader, SearchInput, StatusBadge, inputClass } from "@/components/panel/ui";
import { ClampedName, EmailWarning, Pager } from "@/components/admin/adminParts";
import { ItemThumb } from "@/components/vendor/vendorParts";
import { useToast } from "@/context/ToastContext";
import { adminRequest } from "@/lib/adminApi";
import { scrollToTop } from "@/lib/scrollPanel";
import { attributeLabel, formatItemPrice } from "@/lib/vendorItems";
import { formatDisplayDate, formatDisplayDateTime } from "@/lib/formatDate";

const PAGE_SIZE = 25;
const STATES = ["all", "pending", "rejected", "visible", "hidden", "deleting"];

export default function AdminListings() {
  const { toast } = useToast();
  // Kept in the address, so the bell and the dashboard can open the approval queue directly
  const [params, setParams] = useSearchParams();
  const state = STATES.includes(params.get("state")) ? params.get("state") : "all";
  const [reviewing, setReviewing] = useState(null);
  const [storeId, setStoreId] = useState("");
  const [stores, setStores] = useState([]);
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [notice, setNotice] = useState(null);
  const [hiding, setHiding] = useState(null);
  const [reason, setReason] = useState("");
  const [reasonError, setReasonError] = useState("");
  const [busyId, setBusyId] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [confirmDelete, setConfirmDelete] = useState(null);
  const [confirmBulkDelete, setConfirmBulkDelete] = useState(false);
  const [bulkBusy, setBulkBusy] = useState(false);

  useEffect(() => {
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 300);
    return () => clearTimeout(t);
  }, [search]);

  useEffect(() => {
    setPage(1);
  }, [state]);

  // Stores for the filter
  useEffect(() => {
    adminRequest("/api/admin/vendors?status=all&limit=100").then((r) => {
      if (r.ok) setStores((r.data.vendors || []).map((v) => ({ storeId: v.storeId, storeName: v.storeName || v.slug || v.storeId })).sort((a, b) => a.storeName.localeCompare(b.storeName)));
    });
  }, []);

  const load = useCallback(async () => {
    const params = new URLSearchParams({ skip: String((page - 1) * PAGE_SIZE), limit: String(PAGE_SIZE) });
    if (query) params.set("search", query);
    if (storeId) params.set("storeId", storeId);
    if (state !== "all") params.set("state", state);
    const r = await adminRequest(`/api/admin/listings?${params}`);
    if (r.ok) {
      setResult(r.data);
      setSelected(new Set());
      setLoadError("");
    } else {
      setResult((prev) => prev || { listings: [], total: 0 });
      setLoadError(r.message);
    }
  }, [page, query, storeId, state]);

  useEffect(() => {
    load();
  }, [load]);

  const after = async (r, successText) => {
    if (r.ok) {
      setNotice({ tone: "success", message: successText, warning: r.warning });
      toast.success(successText);
    } else {
      setNotice({ tone: "error", message: r.message });
      toast.error(r.message);
    }
    scrollToTop();
    await load();
  };

  const hide = async () => {
    const text = reason.trim();
    if (text.length < 5 || text.length > 500) {
      setReasonError("Give the vendor a reason of 5 to 500 characters.");
      return;
    }
    const item = hiding;
    setBusyId(item.productId);
    const r = await adminRequest(`/api/admin/listings/${encodeURIComponent(item.productId)}/hide`, { method: "POST", body: { reason: text } });
    setBusyId(null);
    if (!r.ok && r.status === 400) {
      setReasonError(r.message);
      return;
    }
    setHiding(null);
    await after(r, `“${item.productName}” from ${item.storeName || "this store"} is hidden from customers.`);
  };

  /** Approve, or decline with a reason. Returns the reason's error text, if any. */
  const decide = async (item, decision, text) => {
    setBusyId(item.productId);
    const r = await adminRequest(`/api/admin/listings/${encodeURIComponent(item.productId)}/${decision}`, {
      method: "POST",
      body: { updatedAt: item.updatedAt, ...(decision === "reject" ? { reason: text } : {}) },
    });
    setBusyId(null);
    if (!r.ok && r.status === 400) return r.message;
    setReviewing(null);
    await after(r, decision === "approve" ? `“${item.productName}” is approved.` : `“${item.productName}” is declined. The vendor can fix it and send it again.`);
    return "";
  };

  const restore = async (item) => {
    setBusyId(item.productId);
    const r = await adminRequest(`/api/admin/listings/${encodeURIComponent(item.productId)}/restore`, { method: "POST", body: {} });
    setBusyId(null);
    await after(r, `“${item.productName}” is no longer hidden. It shows again if the vendor has it switched on.`);
  };

  const deleteOne = async () => {
    const item = confirmDelete;
    if (!item) return;
    setBusyId(item.productId);
    const r = await adminRequest(`/api/admin/listings/${encodeURIComponent(item.productId)}`, { method: "DELETE" });
    setBusyId(null);
    setConfirmDelete(null);
    await after(r, r.data?.message || `“${item.productName}” is hidden and will be deleted in 7 days.`);
  };

  const cancelDelete = async (item) => {
    setBusyId(item.productId);
    const r = await adminRequest(`/api/admin/listings/${encodeURIComponent(item.productId)}/cancel-delete`, { method: "POST", body: {} });
    setBusyId(null);
    await after(r, r.data?.message || `Deletion of “${item.productName}” cancelled.`);
  };

  const deleteSelected = async () => {
    const productIds = Array.from(selected);
    if (productIds.length === 0) return;
    setBulkBusy(true);
    const r = await adminRequest("/api/admin/listings/bulk-delete", { method: "POST", body: { productIds } });
    setBulkBusy(false);
    setConfirmBulkDelete(false);
    await after(r, r.data?.message || "Selected items are hidden and will be deleted in 7 days.");
  };

  const rows = result?.listings || [];
  const allSelected = rows.length > 0 && rows.every((item) => selected.has(item.productId));

  const toggle = (id) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleAll = () => {
    setSelected((prev) => {
      const next = new Set(prev);
      rows.forEach((item) => {
        if (allSelected) next.delete(item.productId);
        else next.add(item.productId);
      });
      return next;
    });
  };
  const totalPages = result ? Math.max(1, Math.ceil((result.total || 0) / PAGE_SIZE)) : 1;

  return (
    <>
      <PageHeader title="Listings" description="Approve new and changed items before customers see them. Hide or delete an item that breaks the rules." />
      {notice && (
        <Notice tone={notice.tone} icon={notice.tone === "success" ? CheckCircle2 : undefined} className="mb-4" onDismiss={() => setNotice(null)}>
          {notice.message}
        </Notice>
      )}
      {notice?.warning && <EmailWarning className="mb-4" warning={notice.warning} />}
      {loadError && (
        <Notice tone="error" className="mb-4">
          {loadError}
        </Notice>
      )}
      <FilterTabs
        label="Moderation state"
        value={state}
        onChange={(k) => setParams(k === "all" ? {} : { state: k }, { replace: true })}
        tabs={[
          { key: "all", label: "All" },
          { key: "pending", label: "Waiting for approval" },
          { key: "rejected", label: "Declined" },
          { key: "visible", label: "Approved" },
          { key: "hidden", label: "Hidden" },
          { key: "deleting", label: "Being deleted" },
        ]}
      />
      <div className="mb-4 flex flex-col gap-3 sm:flex-row">
        <SearchInput id="listing-search" label="Search listings" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Item or store name" className="w-full sm:max-w-sm" />
        <div className="w-full sm:max-w-xs">
          <label htmlFor="listing-store" className="sr-only">
            Store
          </label>
          <select
            id="listing-store"
            value={storeId}
            onChange={(e) => {
              setStoreId(e.target.value);
              setPage(1);
            }}
            className={inputClass(false)}
          >
            <option value="">All stores</option>
            {stores.map((s) => (
              <option key={s.storeId} value={s.storeId}>
                {s.storeName}
              </option>
            ))}
          </select>
        </div>
      </div>

      {result === null ? (
        <LoadingState label="Loading listings…" />
      ) : rows.length === 0 ? (
        <EmptyState icon={Package} title={state === "pending" && !query && !storeId ? "Nothing waiting for approval" : "No listings match"} description={query || storeId || state !== "all" ? "Try a different search or filter." : undefined} />
      ) : (
        <>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-stone-200 bg-white px-4 py-2.5">
            <label className="flex cursor-pointer items-center gap-2 text-sm font-medium text-stone-700">
              <input
                type="checkbox"
                checked={allSelected}
                onChange={toggleAll}
                className="size-4 rounded border-stone-300 text-orange-600 focus:ring-blue-500"
              />
              Select all on this page ({rows.length})
            </label>
            {selected.size > 0 && (
              <button type="button" className="btn btn-danger btn-sm" disabled={bulkBusy} onClick={() => setConfirmBulkDelete(true)}>
                <Trash2 size={15} aria-hidden="true" /> Delete selected ({selected.size})
              </button>
            )}
          </div>
          <ul className="card divide-y divide-stone-100 overflow-hidden">
            {rows.map((item) => {
              const busy = busyId === item.productId;
              const isSelected = selected.has(item.productId);
              const deleting = Boolean(item.deleteAfter);
              return (
                <li key={item.productId} className="flex flex-wrap items-start gap-3 px-4 py-4 sm:flex-nowrap sm:items-center sm:px-5">
                  <input
                    type="checkbox"
                    checked={isSelected}
                    onChange={() => toggle(item.productId)}
                    aria-label={`Select ${item.productName}`}
                    className="mt-1 size-4 shrink-0 rounded border-stone-300 text-orange-600 focus:ring-blue-500 sm:mt-0"
                  />
                  <ItemThumb product={{ images: item.image ? [item.image] : [], category: item.category }} entityType="shopkeeper" size="size-12" />
                  <div className="min-w-0 flex-1">
                    <p className="text-sm font-medium text-stone-900">
                      <ClampedName>{item.productName}</ClampedName>
                    </p>
                    <p className="text-sm text-stone-500">
                      <ClampedName>{item.storeName || item.storeId}</ClampedName>
                    </p>
                    <div className="mt-1 flex flex-wrap items-center gap-2">
                      <span className="text-sm text-stone-600">{formatItemPrice(item)}</span>
                      {deleting ? (
                        <StatusBadge tone="danger">Deleting on {formatDisplayDate(item.deleteAfter)}</StatusBadge>
                      ) : item.hidden ? (
                        <StatusBadge tone="danger">Hidden</StatusBadge>
                      ) : item.approvalStatus === "pending" ? (
                        <StatusBadge tone="warn">Waiting for approval</StatusBadge>
                      ) : item.approvalStatus === "rejected" ? (
                        <StatusBadge tone="danger">Declined</StatusBadge>
                      ) : (
                        <StatusBadge tone="success">Approved</StatusBadge>
                      )}
                      {!item.vendorActive && <StatusBadge tone="neutral">Switched off by vendor</StatusBadge>}
                    </div>
                    {item.hidden && !deleting && item.moderation?.reason && <p className="mt-1 text-sm break-words text-red-800">Reason: {item.moderation.reason}</p>}
                    {!item.hidden && item.approvalStatus === "rejected" && item.approvalReason && <p className="mt-1 text-sm break-words text-red-800">Reason: {item.approvalReason}</p>}
                  </div>
                  <div className="ml-auto flex shrink-0 items-center gap-2">
                    {deleting ? (
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => cancelDelete(item)} aria-label={`Cancel deletion of ${item.productName}`}>
                        {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <RotateCcw size={15} aria-hidden="true" />} Cancel deletion
                      </button>
                    ) : item.hidden ? (
                      <button type="button" className="btn btn-secondary btn-sm" disabled={busy} onClick={() => restore(item)} aria-label={`Restore ${item.productName}`}>
                        {busy ? <Loader2 size={15} className="animate-spin" aria-hidden="true" /> : <Eye size={15} aria-hidden="true" />} Restore
                      </button>
                    ) : item.approvalStatus === "pending" ? (
                      <button type="button" className="btn btn-primary btn-sm" disabled={busy} onClick={() => setReviewing(item)} aria-label={`Review ${item.productName}`}>
                        <Eye size={15} aria-hidden="true" /> Review
                      </button>
                    ) : item.approvalStatus === "rejected" ? null : (
                      <button
                        type="button"
                        className="btn btn-secondary btn-sm"
                        disabled={busy}
                        onClick={() => {
                          setReason("");
                          setReasonError("");
                          setHiding(item);
                        }}
                        aria-label={`Hide ${item.productName}`}
                      >
                        <EyeOff size={15} aria-hidden="true" /> Hide
                      </button>
                    )}
                    {!deleting && (
                      <button
                        type="button"
                        className="btn btn-danger btn-sm"
                        disabled={busy}
                        onClick={() => setConfirmDelete(item)}
                        aria-label={`Delete ${item.productName}`}
                      >
                        <Trash2 size={15} aria-hidden="true" /> Delete
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        </>
      )}
      <Pager page={page} totalPages={totalPages} onPage={setPage} total={result?.total} noun="listings" />

      {reviewing && <ReviewModal key={reviewing.productId} item={reviewing} busy={busyId === reviewing.productId} onDecide={decide} onClose={() => setReviewing(null)} />}

      {hiding && (
        <Modal
          title="Hide this listing?"
          subtitle="It disappears from the marketplace and the store straight away. The vendor is emailed the reason and can't show it again themselves."
          icon={EyeOff}
          busy={busyId === hiding.productId}
          onClose={() => setHiding(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" disabled={busyId === hiding.productId} onClick={() => setHiding(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" disabled={busyId === hiding.productId} onClick={hide}>
                {busyId === hiding.productId ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <EyeOff size={16} aria-hidden="true" />} Hide
              </button>
            </div>
          }
        >
          <p className="text-sm font-medium break-words text-stone-900">{hiding.productName}</p>
          <p className="mb-4 text-sm break-words text-stone-500">{hiding.storeName}</p>
          <Field id="hide-reason" label="Reason for the vendor" error={reasonError} hint="5 to 500 characters.">
            <textarea
              id="hide-reason"
              data-autofocus
              rows={3}
              maxLength={500}
              value={reason}
              onChange={(e) => {
                setReason(e.target.value);
                setReasonError("");
              }}
              aria-invalid={Boolean(reasonError)}
              aria-describedby={reasonError ? "hide-reason-error" : undefined}
              placeholder="For example, the photos show a different product."
              className={inputClass(reasonError)}
            />
          </Field>
        </Modal>
      )}

      {confirmDelete && (
        <Modal
          title="Delete this listing?"
          subtitle="It's hidden straight away. You can cancel for 7 days, then it and its photos are deleted for good."
          icon={Trash2}
          busy={busyId === confirmDelete.productId}
          onClose={() => setConfirmDelete(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" disabled={busyId === confirmDelete.productId} onClick={() => setConfirmDelete(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" disabled={busyId === confirmDelete.productId} onClick={deleteOne}>
                {busyId === confirmDelete.productId ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Delete
              </button>
            </div>
          }
        >
          <p className="text-sm font-medium break-words text-stone-900">{confirmDelete.productName}</p>
          <p className="text-sm break-words text-stone-500">{confirmDelete.storeName || confirmDelete.storeId}</p>
        </Modal>
      )}

      {confirmBulkDelete && (
        <Modal
          title={`Delete ${selected.size} selected listing${selected.size === 1 ? "" : "s"}?`}
          subtitle="They're hidden straight away. You can cancel each one for 7 days, then they and their photos are deleted for good."
          icon={Trash2}
          busy={bulkBusy}
          onClose={() => setConfirmBulkDelete(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" disabled={bulkBusy} onClick={() => setConfirmBulkDelete(false)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" disabled={bulkBusy} onClick={deleteSelected}>
                {bulkBusy ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />} Delete {selected.size}
              </button>
            </div>
          }
        >
          <p className="text-sm text-stone-700">{selected.size} listing{selected.size === 1 ? "" : "s"} selected on this page.</p>
        </Modal>
      )}
    </>
  );
}

/** Everything a customer would see on the item, with approve and decline. */
function ReviewModal({ item, busy, onDecide, onClose }) {
  const [declining, setDeclining] = useState(false);
  const [reason, setReason] = useState("");
  const [error, setError] = useState("");
  const isService = item.listingType === "service";

  const decline = async () => {
    const text = reason.trim();
    if (text.length < 5) {
      setError("Give the vendor a reason of 5 to 500 characters.");
      return;
    }
    setError(await onDecide(item, "reject", text));
  };

  const spinner = <Loader2 size={16} className="animate-spin" aria-hidden="true" />;
  return (
    <Modal
      title={item.productName}
      subtitle={`${item.storeName || item.storeId}${item.submittedAt ? ` · sent ${formatDisplayDateTime(item.submittedAt)}` : ""}`}
      icon={Package}
      size="lg"
      busy={busy}
      onClose={onClose}
      footer={
        <div className="flex justify-end gap-2">
          {declining ? (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDeclining(false)}>
                Back
              </button>
              <button type="button" className="btn btn-danger" disabled={busy} onClick={decline}>
                {busy ? spinner : <X size={16} aria-hidden="true" />} Decline item
              </button>
            </>
          ) : (
            <>
              <button type="button" className="btn btn-secondary" disabled={busy} onClick={() => setDeclining(true)}>
                <X size={16} aria-hidden="true" /> Decline
              </button>
              <button type="button" className="btn btn-primary" disabled={busy} onClick={async () => setError(await onDecide(item, "approve"))}>
                {busy ? spinner : <Check size={16} aria-hidden="true" />} Approve
              </button>
            </>
          )}
        </div>
      }
    >
      {declining ? (
        <Field id="decline-reason" label="Reason for the vendor" error={error} hint="5 to 500 characters. It's emailed to the vendor.">
          <textarea
            id="decline-reason"
            autoFocus
            rows={3}
            maxLength={500}
            value={reason}
            onChange={(e) => {
              setReason(e.target.value);
              setError("");
            }}
            aria-invalid={Boolean(error)}
            aria-describedby={error ? "decline-reason-error" : undefined}
            placeholder="For example, the label shows this is made outside India."
            className={inputClass(error)}
          />
        </Field>
      ) : (
        <div className="space-y-4">
          {error && <Notice tone="error">{error}</Notice>}
          {item.images.length > 0 && (
            <ul className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {item.images.map((src, i) => (
                <li key={src}>
                  <a href={src} target="_blank" rel="noreferrer" aria-label={`Open photo ${i + 1}`}>
                    <img src={src} alt={`Photo ${i + 1}`} className="aspect-square w-full rounded-lg border border-stone-200 bg-stone-50 object-contain" />
                  </a>
                </li>
              ))}
            </ul>
          )}
          <DetailList
            rows={[
              ["Type", isService ? "Service" : "Product"],
              ["Country of origin", isService ? "" : item.countryOfOrigin || "Not given"],
              ["Price", formatItemPrice(item)],
              ["Category", [item.category, item.subCategory].filter(Boolean).join(", ")],
              ["Brand", item.brand],
              ...Object.entries(item.attributes || {}).map(([k, v]) => [attributeLabel(k), typeof v === "string" || typeof v === "number" ? String(v) : ""]),
              ["Search words", item.tags.join(", ")],
            ]}
          />
          {item.shortDescription && <p className="text-sm break-words text-stone-700">{item.shortDescription}</p>}
          {item.description && item.description !== item.shortDescription && <p className="text-sm break-words whitespace-pre-line text-stone-700">{item.description}</p>}
        </div>
      )}
    </Modal>
  );
}
