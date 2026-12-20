import { useState } from "react";
import { Link } from "react-router-dom";
import { CheckCircle2, FileText, Loader2, Mail, Send, Trash2, Upload } from "lucide-react";
import { AuthLayout, Field, FormSection, Modal, Notice, inputClass } from "@/components/panel/ui";
import { TERMS_AND_CONDITIONS, TERMS_VERSION } from "@/data/termsData";
import { useCategories } from "@/hooks/useCategories";
import { apiFetch } from "@/lib/apiClient";
import { toMessage } from "@/lib/formatDate";
import { uploadApplicationFile } from "@/lib/mediaUpload";
import { scrollToTop } from "@/lib/scrollPanel";

const toSlug = (value) =>
  String(value || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

const NON_GST_DOC_TYPES = [
  "Aadhaar Card",
  "PAN Card",
  "Udyam Registration",
  "Shop & Establishment / Trade License",
];

const SELLER_TYPE_OPTIONS = [
  { id: "shopkeeper", label: "Products (Retail / Wholesale / Store)" },
  { id: "service_provider", label: "Services (Repair / Installation / Consultation)" },
  { id: "farmer", label: "Farm Produce (Farmer)" },
];

export default function VendorApply() {
  const { productCategories, serviceCategories } = useCategories();
  const [formData, setFormData] = useState({
    name: "",
    email: "",
    storeName: "",
    slug: "",
    subdomain: "",
    phone: "",
    description: "",
    city: "",
    state: "",
    gstStatus: "gst",
    gstin: "",
    nonGstDocType: NON_GST_DOC_TYPES[0],
  });
  const [code, setCode] = useState("");
  const [codeSent, setCodeSent] = useState(false);
  const [emailVerified, setEmailVerified] = useState(false);
  const [kycDocument, setKycDocument] = useState(null);
  const [outletPhotos, setOutletPhotos] = useState([null, null]);
  const [uploadingSlot, setUploadingSlot] = useState(null);
  const [agreeTerms, setAgreeTerms] = useState(false);
  const [sellerTypes, setSellerTypes] = useState(["shopkeeper"]);
  const [storeCategories, setStoreCategories] = useState([]);
  const [termsModalOpen, setTermsModalOpen] = useState(false);

  const [loading, setLoading] = useState(false);
  const [codeLoading, setCodeLoading] = useState(false);
  const [verifyLoading, setVerifyLoading] = useState(false);
  const [error, setError] = useState("");
  const [success, setSuccess] = useState(false);
  const [warning, setWarning] = useState("");

  const handleInputChange = (e) => {
    const { name, value } = e.target;
    if (name === "email") {
      setEmailVerified(false);
    }
    setFormData((prev) => {
      const updated = { ...prev, [name]: value };
      // Suggest the slug and subdomain from the store name until the applicant edits them
      if (name === "storeName") {
        const before = toSlug(prev.storeName);
        if (!prev.slug || prev.slug === before) updated.slug = toSlug(value);
        if (!prev.subdomain || prev.subdomain === before) updated.subdomain = toSlug(value);
      }
      return updated;
    });
  };

  const fail = (msg) => {
    setError(toMessage(msg));
    scrollToTop();
  };

  const handleRequestCode = async () => {
    setError("");
    if (!formData.email.trim() || !formData.email.includes("@")) {
      fail("Please provide a valid email address.");
      return;
    }
    try {
      setCodeLoading(true);
      const res = await apiFetch("/api/vendor/apply/request-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(toMessage(data, "Failed to send verification code."));
      setCodeSent(true);
      setEmailVerified(false);
    } catch (err) {
      fail(err);
    } finally {
      setCodeLoading(false);
    }
  };

  const handleVerifyCode = async () => {
    setError("");
    if (!code.trim() || code.trim().length !== 6) {
      fail("Please enter the 6-digit verification code sent to your email.");
      return;
    }
    try {
      setVerifyLoading(true);
      const res = await apiFetch("/api/vendor/apply/verify-code", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email: formData.email.trim(), code: code.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(toMessage(data, "Invalid verification code."));
      setEmailVerified(true);
    } catch (err) {
      fail(err);
    } finally {
      setVerifyLoading(false);
    }
  };

  const handleKycUpload = async (file) => {
    if (!file) return;
    setError("");
    try {
      setUploadingSlot("kyc");
      const uploaded = await uploadApplicationFile(file, { email: formData.email.trim(), kind: "kyc_doc" });
      setKycDocument({
        ...uploaded,
        docType: formData.gstStatus === "gst" ? "GST Registration Certificate" : formData.nonGstDocType,
      });
    } catch (err) {
      fail(err);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleOutletPhotoUpload = async (index, file) => {
    if (!file) return;
    setError("");
    try {
      setUploadingSlot(`outlet_${index}`);
      const uploaded = await uploadApplicationFile(file, { email: formData.email.trim(), kind: "outlet_photo" });
      setOutletPhotos((prev) => prev.map((item, idx) => (idx === index ? uploaded : item)));
    } catch (err) {
      fail(err);
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    if (!codeSent || !emailVerified) {
      fail("Please verify your email address with the 6-digit code first.");
      return;
    }
    if (sellerTypes.length === 0) {
      fail("Please select at least one seller type (Products, Services, or Farm Produce).");
      return;
    }
    if (storeCategories.length === 0) {
      fail("Please select at least one business category.");
      return;
    }
    if (formData.gstStatus === "gst" && !formData.gstin.trim()) {
      fail("Please enter your 15-character GSTIN.");
      return;
    }
    if (!kycDocument?.url) {
      fail(
        formData.gstStatus === "gst"
          ? "Please upload your GST Registration Certificate."
          : "Please upload your KYC verification document."
      );
      return;
    }
    if (!outletPhotos[0]?.url || !outletPhotos[1]?.url) {
      fail("Please upload 2 photos of your store, office, or factory outlet.");
      return;
    }
    if (!agreeTerms) {
      fail("Please read and agree to the BharatShopy Terms & Services.");
      return;
    }

    try {
      setLoading(true);
      const res = await apiFetch("/api/vendor/apply", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: formData.name,
          email: formData.email,
          storeName: formData.storeName,
          slug: formData.slug,
          subdomain: formData.subdomain,
          phone: formData.phone,
          entityType: sellerTypes[0],
          sellerTypes,
          storeCategory: storeCategories.join(", "),
          storeCategories,
          description: formData.description,
          code: code.trim(),
          address: { city: formData.city, state: formData.state },
          gstStatus: formData.gstStatus,
          gstin: formData.gstStatus === "gst" ? formData.gstin.trim().toUpperCase() : "",
          kycDocument,
          outletPhotos,
          agreeTerms: true,
          termsVersion: TERMS_VERSION,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(toMessage(data, "Failed to submit application."));
      setWarning(typeof data.warning === "string" ? data.warning : "");
      setSuccess(true);
      scrollToTop();
    } catch (err) {
      fail(err);
    } finally {
      setLoading(false);
    }
  };

  if (success) {
    return (
      <AuthLayout title="Application submitted">
        <div className="text-center">
          <span className="mx-auto mb-4 flex size-14 items-center justify-center rounded-full bg-emerald-50 text-emerald-600">
            <CheckCircle2 size={28} aria-hidden="true" />
          </span>
          <p className="text-sm text-stone-600">
            Thank you for applying to sell on BharatShopy. Our moderation team will review your store application, KYC document, and outlet photos for{" "}
            <strong className="break-words text-stone-900">{formData.storeName}</strong>. You will receive an email update at{" "}
            <strong className="break-all text-stone-900">{formData.email}</strong> once approved.
          </p>
          {warning && (
            <Notice tone="warn" className="mt-4 text-left">
              Your application is saved, but the confirmation email couldn&apos;t be sent. You don&apos;t need to apply again.
            </Notice>
          )}
          <div className="mt-6 grid gap-2">
            <Link to="/vendor/login" className="btn btn-primary">
              Go to vendor sign in
            </Link>
            <Link to="/" className="btn btn-ghost">
              Back to the marketplace
            </Link>
          </div>
        </div>
      </AuthLayout>
    );
  }

  return (
    <AuthLayout
      wide
      title="Apply to sell on BharatShopy"
      subtitle="Join local shopkeepers, farmers, and service providers reaching customers across India. You can choose your product or service categories when publishing listings."
      footer={
        <>
          Already an approved vendor?{" "}
          <Link to="/vendor/login" className="link font-semibold">
            Sign in here
          </Link>
        </>
      }
    >
      {error && (
        <Notice tone="error" className="mb-6">
          {error}
        </Notice>
      )}
      <form onSubmit={handleSubmit} className="space-y-6">
        <FormSection id="verify" step={1} title="Verify your email" description="We'll send a 6-digit code. Verify it to unlock document uploads.">
          <Field id="email" label="Email address">
            <div className="flex flex-col gap-2 sm:flex-row">
              <input
                id="email"
                name="email"
                type="email"
                autoComplete="email"
                required
                placeholder="vendor@example.com"
                value={formData.email}
                onChange={handleInputChange}
                className={inputClass(false, "flex-1")}
              />
              <button type="button" onClick={handleRequestCode} disabled={codeLoading || !formData.email} className="btn btn-secondary">
                {codeLoading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Mail size={16} aria-hidden="true" />}
                {codeSent ? "Resend code" : "Send code"}
              </button>
            </div>
          </Field>
          {codeSent && !emailVerified && (
            <>
              <Notice tone="info" icon={Mail}>
                Verification code sent to <span className="break-all font-medium">{formData.email}</span>. Please check your inbox (and spam folder if needed).
              </Notice>
              <Field id="code" label="6-digit verification code">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  <input
                    id="code"
                    type="text"
                    inputMode="numeric"
                    autoComplete="one-time-code"
                    maxLength={6}
                    placeholder="123456"
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    className={inputClass(false, "text-center text-xl font-bold tracking-widest sm:max-w-48")}
                  />
                  <button type="button" onClick={handleVerifyCode} disabled={verifyLoading || code.trim().length !== 6} className="btn btn-primary">
                    {verifyLoading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <CheckCircle2 size={16} aria-hidden="true" />}
                    Verify email
                  </button>
                </div>
              </Field>
            </>
          )}
          {emailVerified && (
            <Notice tone="success" icon={CheckCircle2}>
              Email <span className="break-all font-medium">{formData.email}</span> verified. You can now upload your documents below.
            </Notice>
          )}
        </FormSection>

        <FormSection id="about" step={2} title="You and your store">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="name" label="Your full name">
              <input id="name" name="name" type="text" autoComplete="name" required placeholder="For example, Ramesh Patel" value={formData.name} onChange={handleInputChange} className={inputClass(false)} />
            </Field>
            <Field id="storeName" label="Store or business name">
              <input id="storeName" name="storeName" type="text" required placeholder="For example, Patel Enterprises" value={formData.storeName} onChange={handleInputChange} className={inputClass(false)} />
            </Field>
          </div>
          <Field id="description" label="Store description" optional>
            <textarea
              id="description"
              name="description"
              rows={3}
              placeholder="Tell customers about the products or services you offer"
              value={formData.description}
              onChange={handleInputChange}
              className={inputClass(false)}
            />
          </Field>
          <fieldset>
            <legend className="field-label">What do you offer? (Select all that apply)</legend>
            <div className="grid gap-2.5 sm:grid-cols-3">
              {SELLER_TYPE_OPTIONS.map((opt) => {
                const checked = sellerTypes.includes(opt.id);
                return (
                  <label
                    key={opt.id}
                    className="flex cursor-pointer items-start gap-2.5 rounded-lg border-2 border-stone-200 p-3 hover:border-stone-300 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50/50"
                  >
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() => {
                        setSellerTypes((prev) =>
                          prev.includes(opt.id) ? prev.filter((t) => t !== opt.id) : [...prev, opt.id]
                        );
                      }}
                      className="checkbox mt-0.5"
                    />
                    <span className="text-sm font-medium text-stone-900">{opt.label}</span>
                  </label>
                );
              })}
            </div>
          </fieldset>
          <fieldset>
            <legend className="field-label">Business categories (Select one or more)</legend>
            <div className="flex flex-wrap gap-2">
              {[...new Set([
                ...(sellerTypes.includes("shopkeeper") || sellerTypes.includes("farmer") || sellerTypes.length === 0 ? productCategories : []),
                ...(sellerTypes.includes("service_provider") ? serviceCategories : []),
              ])].map((cat) => {
                const selected = storeCategories.includes(cat);
                return (
                  <label
                    key={cat}
                    className="cursor-pointer rounded-lg border border-stone-300 px-3 py-1.5 text-sm font-medium text-stone-700 hover:border-stone-400 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50 has-[:checked]:text-brand-800"
                  >
                    <input
                      type="checkbox"
                      checked={selected}
                      onChange={() =>
                        setStoreCategories((prev) =>
                          prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
                        )
                      }
                      className="sr-only"
                    />
                    {cat}
                  </label>
                );
              })}
            </div>
          </fieldset>
        </FormSection>

        <FormSection id="address" step={3} title="Store web address" description="Lowercase letters, numbers and hyphens. Suggested from your store name.">
          <div className="grid gap-5 sm:grid-cols-2">
            <Field id="slug" label="Store link name" hint={`Marketplace link: /shop/${formData.slug || "your-slug"}`}>
              <input id="slug" name="slug" type="text" required placeholder="patel-enterprises" value={formData.slug} onChange={handleInputChange} className={inputClass(false, "font-mono")} />
            </Field>
            <Field id="subdomain" label="Subdomain" hint={`Your own site: ${formData.subdomain || "your-store"}.bharatshopy.com`}>
              <input id="subdomain" name="subdomain" type="text" required placeholder="patel-enterprises" value={formData.subdomain} onChange={handleInputChange} className={inputClass(false, "font-mono")} />
            </Field>
          </div>
        </FormSection>

        <FormSection id="contact" step={4} title="Contact and location">
          <div className="grid gap-5 sm:grid-cols-3">
            <Field id="phone" label="Phone or WhatsApp" optional>
              <input id="phone" name="phone" type="tel" inputMode="tel" autoComplete="tel" placeholder="+91 9876543210" value={formData.phone} onChange={handleInputChange} className={inputClass(false)} />
            </Field>
            <Field id="city" label="City" optional>
              <input id="city" name="city" type="text" autoComplete="address-level2" placeholder="For example, Raipur" value={formData.city} onChange={handleInputChange} className={inputClass(false)} />
            </Field>
            <Field id="state" label="State" optional>
              <input id="state" name="state" type="text" autoComplete="address-level1" placeholder="For example, Chhattisgarh" value={formData.state} onChange={handleInputChange} className={inputClass(false)} />
            </Field>
          </div>
        </FormSection>

        <FormSection
          id="kyc"
          step={5}
          title="KYC & outlet photos"
          description="Upload your GST Registration Certificate (or Non-GST KYC document) and 2 photos of your store, office, or factory outlet."
        >
          {!emailVerified && (
            <Notice tone="warn">Verify your email in Step 1 to enable document and photo uploads.</Notice>
          )}

          <fieldset>
            <legend className="field-label">GST registration status</legend>
            <div className="grid gap-3 sm:grid-cols-2">
              {[
                { id: "gst", label: "GST Registered", hint: "Upload GST Registration Certificate" },
                { id: "non_gst", label: "Non-GST Vendor", hint: "Upload Aadhaar, PAN, Udyam, or Trade License" },
              ].map((opt) => (
                <label
                  key={opt.id}
                  className="flex cursor-pointer items-start gap-3 rounded-lg border-2 border-stone-200 p-3 hover:border-stone-300 has-[:checked]:border-brand-600 has-[:checked]:bg-brand-50/50"
                >
                  <input
                    type="radio"
                    name="gstStatus"
                    value={opt.id}
                    checked={formData.gstStatus === opt.id}
                    onChange={(e) => {
                      handleInputChange(e);
                      setKycDocument(null);
                    }}
                    className="mt-1 accent-brand-700"
                  />
                  <span>
                    <span className="block text-sm font-semibold text-stone-900">{opt.label}</span>
                    <span className="block text-xs text-stone-500">{opt.hint}</span>
                  </span>
                </label>
              ))}
            </div>
          </fieldset>

          {formData.gstStatus === "gst" ? (
            <Field id="gstin" label="GSTIN (15 characters)">
              <input
                id="gstin"
                name="gstin"
                type="text"
                maxLength={15}
                placeholder="22AAAAA0000A1Z5"
                value={formData.gstin}
                onChange={handleInputChange}
                className={inputClass(false, "font-mono uppercase")}
              />
            </Field>
          ) : (
            <Field id="nonGstDocType" label="KYC document type">
              <select
                id="nonGstDocType"
                name="nonGstDocType"
                value={formData.nonGstDocType}
                onChange={handleInputChange}
                className={inputClass(false)}
              >
                {NON_GST_DOC_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
            </Field>
          )}

          <Field
            id="kyc-upload"
            label={formData.gstStatus === "gst" ? "GST Registration Certificate (PDF or Image, max 10 MB)" : `${formData.nonGstDocType} (PDF or Image, max 10 MB)`}
          >
            {kycDocument ? (
              <div className="flex items-center justify-between gap-3 rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-2 text-sm text-emerald-900">
                  <FileText size={16} className="shrink-0 text-emerald-700" />
                  <span className="truncate font-medium">{kycDocument.originalName}</span>
                </div>
                <button type="button" onClick={() => setKycDocument(null)} className="btn btn-ghost btn-sm text-red-700">
                  <Trash2 size={14} /> Remove
                </button>
              </div>
            ) : (
              <label className={`flex cursor-pointer items-center justify-center gap-2 rounded-lg border-2 border-dashed border-stone-300 bg-stone-50 px-4 py-4 text-sm font-medium text-stone-700 hover:border-stone-400 ${!emailVerified ? "pointer-events-none opacity-50" : ""}`}>
                {uploadingSlot === "kyc" ? <Loader2 size={16} className="animate-spin" /> : <Upload size={16} />}
                {uploadingSlot === "kyc" ? "Uploading document…" : "Choose PDF or image file"}
                <input
                  id="kyc-upload"
                  type="file"
                  accept="image/*,application/pdf"
                  disabled={!emailVerified || uploadingSlot !== null}
                  onChange={(e) => handleKycUpload(e.target.files?.[0])}
                  className="hidden"
                />
              </label>
            )}
          </Field>

          <div>
            <p className="field-label mb-2">Store / Office / Factory Outlet Photos (2 required, max 5 MB each)</p>
            <div className="grid gap-4 sm:grid-cols-2">
              {[0, 1].map((idx) => {
                const photo = outletPhotos[idx];
                const slotKey = `outlet_${idx}`;
                return (
                  <div key={idx} className="rounded-lg border border-stone-200 bg-stone-50 p-3">
                    <p className="mb-2 text-xs font-semibold text-stone-600">Outlet Photo {idx + 1}</p>
                    {photo ? (
                      <div className="space-y-2">
                        <img src={photo.url} alt={`Outlet ${idx + 1}`} className="h-32 w-full rounded-md object-cover" />
                        <button
                          type="button"
                          onClick={() => setOutletPhotos((prev) => prev.map((item, i) => (i === idx ? null : item)))}
                          className="btn btn-ghost btn-sm w-full text-red-700"
                        >
                          <Trash2 size={14} /> Remove photo
                        </button>
                      </div>
                    ) : (
                      <label className={`flex h-32 cursor-pointer flex-col items-center justify-center gap-1.5 rounded-md border-2 border-dashed border-stone-300 bg-white text-xs font-medium text-stone-600 hover:border-stone-400 ${!emailVerified ? "pointer-events-none opacity-50" : ""}`}>
                        {uploadingSlot === slotKey ? <Loader2 size={18} className="animate-spin" /> : <Upload size={18} />}
                        <span>{uploadingSlot === slotKey ? "Uploading…" : `Upload photo ${idx + 1}`}</span>
                        <input
                          type="file"
                          accept="image/*"
                          disabled={!emailVerified || uploadingSlot !== null}
                          onChange={(e) => handleOutletPhotoUpload(idx, e.target.files?.[0])}
                          className="hidden"
                        />
                      </label>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </FormSection>

        <FormSection id="terms" step={6} title="Terms & Services">
          <div className="flex flex-col gap-3">
            <label className="flex cursor-pointer items-start gap-3 text-sm text-stone-700">
              <input
                type="checkbox"
                checked={agreeTerms}
                onChange={(e) => setAgreeTerms(e.target.checked)}
                className="mt-1 size-4 accent-brand-700"
              />
              <span>
                I confirm that all submitted business details, KYC/GST documents, and outlet photographs are accurate, and I agree to the{" "}
                <button type="button" onClick={() => setTermsModalOpen(true)} className="link font-semibold">
                  BharatShopy Terms &amp; Services
                </button>
                .
              </span>
            </label>
            <div>
              <Link to="/terms" target="_blank" rel="noopener noreferrer" className="text-xs font-medium text-stone-500 hover:text-stone-800 hover:underline">
                Open full Terms &amp; Services page in a new tab
              </Link>
            </div>
          </div>
        </FormSection>

        <div className="flex justify-end">
          <button type="submit" disabled={loading || !emailVerified} className="btn btn-primary btn-lg w-full sm:w-auto">
            {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : <Send size={16} aria-hidden="true" />}
            {loading ? "Submitting application…" : "Submit application"}
          </button>
        </div>
      </form>

      {termsModalOpen && (
        <Modal
          title="BharatShopy Terms & Services"
          subtitle={`Version ${TERMS_VERSION}`}
          icon={FileText}
          onClose={() => setTermsModalOpen(false)}
          footer={
            <div className="flex justify-end gap-2">
              <button type="button" className="btn btn-secondary" onClick={() => setTermsModalOpen(false)}>
                Close
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setAgreeTerms(true);
                  setTermsModalOpen(false);
                }}
              >
                Accept Terms &amp; Services
              </button>
            </div>
          }
        >
          <div className="max-h-[60vh] space-y-4 overflow-y-auto pr-2 text-xs text-stone-700">
            {TERMS_AND_CONDITIONS.map((c) => (
              <div key={c.id} className="space-y-1.5 border-b border-stone-100 pb-3 last:border-b-0">
                <h4 className="text-sm font-bold text-stone-900">{c.title}</h4>
                {(c.paragraphs || []).map((p, idx) => (
                  <p key={idx} className="leading-relaxed">
                    {p}
                  </p>
                ))}
                {c.bullets && (
                  <ul className="list-disc space-y-1 pl-4">
                    {c.bullets.map((b, idx) => (
                      <li key={idx}>{b}</li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>
        </Modal>
      )}
    </AuthLayout>
  );
}
