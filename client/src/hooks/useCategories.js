import { useEffect, useState } from "react";
import { PRODUCT_CATEGORIES, SERVICE_CATEGORY_NAMES } from "@/lib/categories";

export function useCategories() {
  const [productCategories, setProductCategories] = useState(PRODUCT_CATEGORIES);
  const [serviceCategories, setServiceCategories] = useState(SERVICE_CATEGORY_NAMES);

  useEffect(() => {
    let active = true;
    fetch("/api/categories")
      .then((res) => (res.ok ? res.json() : null))
      .then((data) => {
        if (!active || !data) return;
        if (Array.isArray(data.productCategories) && data.productCategories.length > 0) {
          setProductCategories(data.productCategories);
        }
        if (Array.isArray(data.serviceCategories) && data.serviceCategories.length > 0) {
          setServiceCategories(data.serviceCategories);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  return {
    productCategories,
    serviceCategories,
    allCategories: [...new Set([...productCategories, ...serviceCategories])],
  };
}
