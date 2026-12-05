import {
  getPublicCategories,
  listAllCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../services/categoryService.js";
import { logAdminAction } from "../services/auditLogService.js";

/** GET /api/categories (public) */
export async function publicCategories(req, res) {
  try {
    const data = await getPublicCategories();
    return res.json(data);
  } catch (err) {
    console.error("publicCategories error:", err);
    return res.status(500).json({ message: "Failed to load categories." });
  }
}

/** GET /api/admin/categories */
export async function listAdminCategories(req, res) {
  try {
    const categories = await listAllCategories();
    return res.json({ categories });
  } catch (err) {
    console.error("listAdminCategories error:", err);
    return res.status(500).json({ message: "Failed to load categories." });
  }
}

/** POST /api/admin/categories */
export async function addAdminCategory(req, res) {
  try {
    const { name, type } = req.body || {};
    const category = await createCategory({ name, type });
    await logAdminAction({
      req,
      action: "category.create",
      targetType: "category",
      targetId: category._id,
      targetName: category.name,
      details: { type: category.type },
    });
    return res.status(201).json({ category });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    console.error("addAdminCategory error:", err);
    return res.status(500).json({ message: "Failed to create category." });
  }
}

/** PUT /api/admin/categories/:id */
export async function editAdminCategory(req, res) {
  try {
    const { id } = req.params;
    const category = await updateCategory(id, req.body || {});
    await logAdminAction({
      req,
      action: "category.update",
      targetType: "category",
      targetId: category._id,
      targetName: category.name,
      details: { type: category.type, isActive: category.isActive },
    });
    return res.json({ category });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    console.error("editAdminCategory error:", err);
    return res.status(500).json({ message: "Failed to update category." });
  }
}

/** DELETE /api/admin/categories/:id */
export async function removeAdminCategory(req, res) {
  try {
    const { id } = req.params;
    const removed = await deleteCategory(id);
    await logAdminAction({
      req,
      action: "category.delete",
      targetType: "category",
      targetId: removed._id,
      targetName: removed.name,
      details: { type: removed.type },
    });
    return res.json({ success: true });
  } catch (err) {
    if (err.status) return res.status(err.status).json({ message: err.message });
    console.error("removeAdminCategory error:", err);
    return res.status(500).json({ message: "Failed to delete category." });
  }
}
