import { useCallback, useEffect, useState } from "react";
import { Loader2, Plus, Power, Tags, Trash2 } from "lucide-react";
import {
  EmptyState,
  Field,
  FilterTabs,
  LoadingState,
  Modal,
  Notice,
  PageHeader,
  SearchInput,
  StatusBadge,
  inputClass,
} from "@/components/panel/ui";
import { useToast } from "@/context/ToastContext";
import { adminRequest } from "@/lib/adminApi";
import { scrollToTop } from "@/lib/scrollPanel";

export default function AdminCategories() {
  const { toast } = useToast();
  const [categories, setCategories] = useState(null);
  const [loadError, setLoadError] = useState("");
  const [tab, setTab] = useState("all");
  const [search, setSearch] = useState("");
  const [notice, setNotice] = useState(null);
  const [busyId, setBusyId] = useState(null);

  const [newName, setNewName] = useState("");
  const [newType, setNewType] = useState("service");
  const [creating, setCreating] = useState(false);

  const [deleting, setDeleting] = useState(null);

  const load = useCallback(async () => {
    const r = await adminRequest("/api/admin/categories");
    if (r.ok) {
      setCategories(Array.isArray(r.data.categories) ? r.data.categories : []);
      setLoadError("");
    } else {
      setCategories((prev) => prev || []);
      setLoadError(r.message);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const handleCreate = async (e) => {
    e.preventDefault();
    const name = newName.trim();
    if (name.length < 2) {
      setNotice({ tone: "error", message: "Category name must be at least 2 characters." });
      return;
    }
    setCreating(true);
    setNotice(null);
    const r = await adminRequest("/api/admin/categories", {
      method: "POST",
      body: { name, type: newType },
    });
    setCreating(false);
    if (r.ok) {
      setNewName("");
      setNotice({ tone: "success", message: `Added ${newType} category “${name}”.` });
      toast.success(`Added “${name}”.`);
      await load();
    } else {
      setNotice({ tone: "error", message: r.message });
      toast.error(r.message);
    }
    scrollToTop();
  };

  const handleToggleActive = async (cat) => {
    setBusyId(cat._id);
    const nextActive = cat.isActive === false;
    const r = await adminRequest(`/api/admin/categories/${encodeURIComponent(cat._id)}`, {
      method: "PUT",
      body: { isActive: nextActive },
    });
    setBusyId(null);
    if (r.ok) {
      toast.success(`${cat.name} ${nextActive ? "enabled" : "disabled"}.`);
      await load();
    } else {
      setNotice({ tone: "error", message: r.message });
      toast.error(r.message);
    }
  };

  const handleDelete = async () => {
    if (!deleting) return;
    setBusyId(deleting._id);
    const r = await adminRequest(`/api/admin/categories/${encodeURIComponent(deleting._id)}`, {
      method: "DELETE",
    });
    setBusyId(null);
    if (r.ok) {
      const removedName = deleting.name;
      setDeleting(null);
      setNotice({ tone: "success", message: `Removed category “${removedName}”.` });
      toast.success(`Removed “${removedName}”.`);
      await load();
    } else {
      toast.error(r.message);
    }
  };

  const list = categories || [];
  const counts = {
    all: list.length,
    product: list.filter((c) => c.type === "product").length,
    service: list.filter((c) => c.type === "service").length,
  };
  const q = search.trim().toLowerCase();
  const shown = list.filter(
    (c) => (tab === "all" || c.type === tab) && (!q || c.name.toLowerCase().includes(q))
  );

  return (
    <>
      <PageHeader
        title="Categories"
        description="Manage product and service categories shown as filter chips on the marketplace and in the vendor item form."
      />

      {notice && (
        <Notice tone={notice.tone} className="mb-4" onDismiss={() => setNotice(null)}>
          {notice.message}
        </Notice>
      )}
      {loadError && (
        <Notice tone="error" className="mb-4">
          {loadError}
        </Notice>
      )}

      <form onSubmit={handleCreate} className="card mb-6 p-4 sm:p-5">
        <h2 className="mb-3 text-sm font-bold text-stone-900">Add new category</h2>
        <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
          <Field id="cat-name" label="Category name">
            <input
              id="cat-name"
              type="text"
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              placeholder="e.g. CCTV Camera Installation & Repair"
              maxLength={60}
              className={inputClass(false)}
            />
          </Field>
          <Field id="cat-type" label="Type">
            <select
              id="cat-type"
              value={newType}
              onChange={(e) => setNewType(e.target.value)}
              className={inputClass(false)}
            >
              <option value="product">Product</option>
              <option value="service">Service</option>
            </select>
          </Field>
          <button type="submit" disabled={creating || !newName.trim()} className="btn btn-primary">
            {creating ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Plus size={16} aria-hidden="true" />}
            Add category
          </button>
        </div>
      </form>

      <FilterTabs
        label="Category type"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: "all", label: "All", count: counts.all },
          { key: "product", label: "Products", count: counts.product },
          { key: "service", label: "Services", count: counts.service },
        ]}
      />

      <SearchInput
        id="cat-search"
        label="Search categories"
        value={search}
        onChange={(e) => setSearch(e.target.value)}
        placeholder="Filter categories by name"
        className="mb-4 w-full sm:max-w-sm"
      />

      {categories === null ? (
        <LoadingState label="Loading categories…" />
      ) : shown.length === 0 ? (
        <EmptyState icon={Tags} title="No categories found" description={search ? "Try a different search." : "Add a category above."} />
      ) : (
        <ul className="space-y-2.5">
          {shown.map((cat) => {
            const busy = busyId === cat._id;
            const active = cat.isActive !== false;
            return (
              <li key={cat._id} className="card flex flex-wrap items-center justify-between gap-3 px-4 py-3">
                <div className="flex min-w-0 items-center gap-2.5">
                  <span className="truncate text-sm font-semibold text-stone-900">{cat.name}</span>
                  <StatusBadge tone={cat.type === "service" ? "info" : "neutral"}>
                    {cat.type === "service" ? "Service" : "Product"}
                  </StatusBadge>
                  {!active && <StatusBadge tone="warn">Hidden</StatusBadge>}
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => handleToggleActive(cat)}
                    className="btn btn-secondary btn-sm"
                  >
                    <Power size={14} aria-hidden="true" />
                    {active ? "Hide" : "Show"}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setDeleting(cat)}
                    className="btn btn-ghost btn-sm text-red-700"
                    aria-label={`Delete ${cat.name}`}
                  >
                    <Trash2 size={14} aria-hidden="true" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}

      {deleting && (
        <Modal
          title="Delete category?"
          subtitle="Existing listings keep their category text, but it will no longer appear in filter chips or new-item dropdowns."
          icon={Trash2}
          busy={busyId === deleting._id}
          onClose={() => setDeleting(null)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setDeleting(null)}>
                Cancel
              </button>
              <button type="button" className="btn btn-danger" disabled={busyId === deleting._id} onClick={handleDelete}>
                {busyId === deleting._id ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Trash2 size={16} aria-hidden="true" />}
                Delete
              </button>
            </div>
          }
        >
          <p className="text-sm font-medium text-stone-900">{deleting.name}</p>
        </Modal>
      )}
    </>
  );
}
