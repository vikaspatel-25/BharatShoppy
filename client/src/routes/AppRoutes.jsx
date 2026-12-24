import { lazy, Suspense, useEffect, useState } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import Header from "../components/layout/header/header.jsx";
import SiteFooter from "../components/layout/SiteFooter.jsx";
import { getTenantSubdomain } from "../lib/domainUtils.js";
import { getPageTitle, isPanelPath } from "./panelRoutes.js";
import { LoadingState } from "../components/panel/ui.jsx";
import { AdminArea, VendorArea } from "../layouts/PanelShells.jsx";

// Every page loads on demand, so shoppers don't download the panels and vendors don't download the admin panel.
const Home = lazy(() => import("../pages/home.jsx"));
const Services = lazy(() => import("../pages/services.jsx"));
const Terms = lazy(() => import("../pages/Terms.jsx"));
const Product = lazy(() => import("../pages/product.jsx"));
const Store = lazy(() => import("../pages/store.jsx"));
const Search = lazy(() => import("../pages/search.jsx"));
const Sell = lazy(() => import("../pages/Sell.jsx"));
const VendorLogin = lazy(() => import("../pages/VendorLogin.jsx"));
const VendorApply = lazy(() => import("../pages/VendorApply.jsx"));
const AdminLogin = lazy(() => import("../pages/AdminLogin.jsx"));
const NotFound = lazy(() => import("../pages/NotFound.jsx"));


const VendorHome = lazy(() => import("../pages/vendor/VendorHome.jsx"));
const VendorItems = lazy(() => import("../pages/vendor/VendorItems.jsx"));
const VendorItemEditor = lazy(() => import("../pages/vendor/VendorItemEditor.jsx"));
const VendorStore = lazy(() => import("../pages/vendor/VendorStore.jsx"));
const VendorPlan = lazy(() => import("../pages/vendor/VendorPlan.jsx"));

const AdminHome = lazy(() => import("../pages/admin/AdminHome.jsx"));
const AdminApplications = lazy(() => import("../pages/admin/AdminApplications.jsx"));
const AdminVendors = lazy(() => import("../pages/admin/AdminVendors.jsx"));
const AdminPlanRequests = lazy(() => import("../pages/admin/AdminPlanRequests.jsx"));
const AdminPlans = lazy(() => import("../pages/admin/AdminPlans.jsx"));
const AdminListings = lazy(() => import("../pages/admin/AdminListings.jsx"));
const AdminCategories = lazy(() => import("../pages/admin/AdminCategories.jsx"));
const AdminBanners = lazy(() => import("../pages/admin/AdminBanners.jsx"));
const AdminAuditLog = lazy(() => import("../pages/admin/AdminAuditLog.jsx"));

function TitleUpdater({ tenant = false }) {
  const { pathname } = useLocation();
  useEffect(() => {
    document.title = getPageTitle(pathname, { tenant });
  }, [pathname, tenant]);
  return null;
}

const pageFallback = <LoadingState />;

/** Vendor portal routes, served on the marketplace host and on tenant subdomains. */
function vendorRoutes() {
  return (
    <>
      <Route element={<VendorArea />}>
        <Route path="/vendor" element={<VendorHome />} />
        <Route path="/vendor/items" element={<VendorItems />} />
        <Route path="/vendor/items/new" element={<VendorItemEditor />} />
        <Route path="/vendor/items/:productId" element={<VendorItemEditor />} />
        <Route path="/vendor/store" element={<VendorStore />} />
        <Route path="/vendor/plan" element={<VendorPlan />} />
      </Route>
      <Route path="/vendor/login" element={<VendorLogin />} />
      <Route path="/manage" element={<Navigate to="/vendor" replace />} />
    </>
  );
}

function AppRoutes() {
  const [tenantSubdomain] = useState(() => getTenantSubdomain());
  const { pathname } = useLocation();

  // Tenant subdomain: the store's own site plus its vendor portal. No marketplace header, no admin panel.
  if (tenantSubdomain) {
    return (
      <Suspense fallback={pageFallback}>
        <TitleUpdater tenant />
        <Routes>
          <Route path="/" element={<Store isolated={true} tenantSubdomain={tenantSubdomain} />} />
          <Route path="/shop" element={<Store isolated={true} tenantSubdomain={tenantSubdomain} />} />
          <Route path="/store" element={<Store isolated={true} tenantSubdomain={tenantSubdomain} />} />
          <Route path="/product/:productId" element={<Product isolated={true} />} />
          <Route path="/terms" element={<Terms />} />
          {vendorRoutes()}
          <Route path="*" element={<Store isolated={true} tenantSubdomain={tenantSubdomain} />} />
        </Routes>
      </Suspense>
    );
  }

  // Marketplace host: the public site, the vendor portal and the admin panel
  return (
    <>
      <TitleUpdater />
      {!isPanelPath(pathname) && <Header />}
      <Suspense fallback={pageFallback}>
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/home" element={<Home />} />
          <Route path="/services" element={<Services />} />
          <Route path="/terms" element={<Terms />} />
          <Route path="/search" element={<Search />} />
          <Route path="/sell" element={<Sell />} />
          <Route path="/product/:productId" element={<Product />} />
          <Route path="/store/:storeId" element={<Store />} />
          <Route path="/shop/:storeId" element={<Store isolated={true} />} />

          {vendorRoutes()}
          <Route path="/vendor/apply" element={<VendorApply />} />

          <Route path="/admin/login" element={<AdminLogin />} />
          <Route element={<AdminArea />}>
            <Route path="/admin" element={<AdminHome />} />
            <Route path="/admin/applications" element={<AdminApplications />} />
            <Route path="/admin/vendors" element={<AdminVendors />} />
            <Route path="/admin/plan-requests" element={<AdminPlanRequests />} />
            <Route path="/admin/plans" element={<AdminPlans />} />
            <Route path="/admin/listings" element={<AdminListings />} />
            <Route path="/admin/categories" element={<AdminCategories />} />
            <Route path="/admin/banners" element={<AdminBanners />} />
            <Route path="/admin/audit-log" element={<AdminAuditLog />} />
          </Route>

          <Route path="*" element={<NotFound />} />
        </Routes>
        {/* Inside Suspense, so the footer doesn't jump up while a page is still loading */}
        {!isPanelPath(pathname) && <SiteFooter />}
      </Suspense>
    </>
  );
}

export default AppRoutes;
