import crypto from "node:crypto";
import mongoose from "mongoose";
import { PRODUCT_CATEGORIES, SERVICE_CATEGORY_NAMES } from "../data/categories.js";

function toSlugId(type, name) {
  const slug = String(name || "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
  return `cat_${type}_${slug || crypto.randomUUID().slice(0, 8)}`;
}

export const DEFAULT_CATEGORIES = [
  ...PRODUCT_CATEGORIES.map((name, i) => ({
    _id: toSlugId("product", name),
    name,
    type: "product",
    isActive: true,
    sortOrder: i + 1,
  })),
  ...SERVICE_CATEGORY_NAMES.map((name, i) => ({
    _id: toSlugId("service", name),
    name,
    type: "service",
    isActive: true,
    sortOrder: i + 1,
  })),
];

// In-memory fallback for unit tests without MongoDB
let inMemoryCategories = null;

export function resetInMemoryCategories() {
  inMemoryCategories = null;
}

function getCol() {
  return mongoose.connection?.db ? mongoose.connection.db.collection("categories") : null;
}

async function ensureSeeded() {
  const col = getCol();
  if (col) {
    const count = await col.countDocuments({});
    if (count === 0) {
      const now = new Date().toISOString();
      for (const c of DEFAULT_CATEGORIES) {
        await col.insertOne({ ...c, createdAt: now, updatedAt: now });
      }
    }
    return col;
  }
  if (!inMemoryCategories) {
    const now = new Date().toISOString();
    inMemoryCategories = DEFAULT_CATEGORIES.map((c) => ({ ...c, createdAt: now, updatedAt: now }));
  }
  return null;
}

export async function listAllCategories() {
  const col = getCol();
  if (col) {
    const docs = await col.find({}).sort({ type: 1, sortOrder: 1, name: 1 }).toArray();
    if (docs.length > 0) return docs;
    return DEFAULT_CATEGORIES;
  }
  return inMemoryCategories || DEFAULT_CATEGORIES;
}

export async function getPublicCategories() {
  const all = await listAllCategories();
  const active = all.filter((c) => c.isActive !== false);
  return {
    productCategories: active.filter((c) => c.type === "product").map((c) => c.name),
    serviceCategories: active.filter((c) => c.type === "service").map((c) => c.name),
  };
}

export async function createCategory({ name, type }) {
  const cleanName = typeof name === "string" ? name.trim() : "";
  if (!cleanName || cleanName.length < 2 || cleanName.length > 60) {
    const err = new Error("Category name must be between 2 and 60 characters.");
    err.status = 400;
    throw err;
  }
  if (!["product", "service"].includes(type)) {
    const err = new Error("Category type must be 'product' or 'service'.");
    err.status = 400;
    throw err;
  }

  const col = await ensureSeeded();
  const existing = await listAllCategories();
  const duplicate = existing.find(
    (c) => c.type === type && c.name.toLowerCase() === cleanName.toLowerCase()
  );
  if (duplicate) {
    const err = new Error(`A ${type} category named '${cleanName}' already exists.`);
    err.status = 409;
    throw err;
  }

  const now = new Date().toISOString();
  const maxOrder = existing
    .filter((c) => c.type === type)
    .reduce((m, c) => Math.max(m, Number(c.sortOrder) || 0), 0);

  const doc = {
    _id: `cat_${type}_${crypto.randomUUID().slice(0, 8)}`,
    name: cleanName,
    type,
    isActive: true,
    sortOrder: maxOrder + 1,
    createdAt: now,
    updatedAt: now,
  };

  if (col) {
    await col.insertOne(doc);
  } else {
    inMemoryCategories.push(doc);
  }
  return doc;
}

export async function updateCategory(id, updates) {
  const col = await ensureSeeded();
  const existing = await listAllCategories();
  const current = existing.find((c) => String(c._id) === String(id));
  if (!current) {
    const err = new Error("Category not found.");
    err.status = 404;
    throw err;
  }

  const nextName = updates.name !== undefined ? String(updates.name).trim() : current.name;
  const nextType = updates.type !== undefined ? updates.type : current.type;
  const nextActive = updates.isActive !== undefined ? Boolean(updates.isActive) : current.isActive !== false;

  if (!nextName || nextName.length < 2 || nextName.length > 60) {
    const err = new Error("Category name must be between 2 and 60 characters.");
    err.status = 400;
    throw err;
  }
  if (!["product", "service"].includes(nextType)) {
    const err = new Error("Category type must be 'product' or 'service'.");
    err.status = 400;
    throw err;
  }

  const duplicate = existing.find(
    (c) => String(c._id) !== String(id) && c.type === nextType && c.name.toLowerCase() === nextName.toLowerCase()
  );
  if (duplicate) {
    const err = new Error(`A ${nextType} category named '${nextName}' already exists.`);
    err.status = 409;
    throw err;
  }

  const patch = {
    name: nextName,
    type: nextType,
    isActive: nextActive,
    updatedAt: new Date().toISOString(),
  };

  if (col) {
    await col.updateOne({ _id: id }, { $set: patch });
  } else {
    Object.assign(current, patch);
  }
  return { ...current, ...patch };
}

export async function deleteCategory(id) {
  const col = await ensureSeeded();
  const existing = await listAllCategories();
  const current = existing.find((c) => String(c._id) === String(id));
  if (!current) {
    const err = new Error("Category not found.");
    err.status = 404;
    throw err;
  }

  if (col) {
    await col.deleteOne({ _id: id });
  } else {
    inMemoryCategories = inMemoryCategories.filter((c) => String(c._id) !== String(id));
  }
  return current;
}
