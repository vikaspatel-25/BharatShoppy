import mongoose from "mongoose";
import dotenv from "dotenv";
dotenv.config();

const mongoUri = process.env.MONGO_URI;
if (!mongoUri) {
  console.error("No MONGO_URI");
  process.exit(1);
}

await mongoose.connect(mongoUri);
const db = mongoose.connection.db;
const now = new Date().toISOString();

// 1. Fix vendor@bharatshopy.com storeId
await db.collection("vendors").updateOne(
  { email: "vendor@bharatshopy.com" },
  {
    $set: {
      name: "Vastra Vendor Owner",
      storeId: "store_0103",
      status: "approved",
      phone: "+919876543210",
      updatedAt: now,
    },
  },
  { upsert: true }
);

// 2. Add vendor accounts for other stores for rich testing
const additionalVendors = [
  {
    _id: "vendor_farmer_01",
    email: "farmer@bharatshopy.com",
    name: "Ramesh Kisan",
    storeId: "store_farmer_01",
    status: "approved",
    phone: "+919876543211",
    createdAt: now,
    updatedAt: now,
  },
  {
    _id: "vendor_service_01",
    email: "service@bharatshopy.com",
    name: "Suresh FixPro",
    storeId: "store_service_01",
    status: "approved",
    phone: "+919876543212",
    createdAt: now,
    updatedAt: now,
  },
  {
    _id: "vendor_kirana_01",
    email: "kirana@bharatshopy.com",
    name: "Mohan Kirana",
    storeId: "store_capped_01",
    status: "approved",
    phone: "+919876543213",
    createdAt: now,
    updatedAt: now,
  },
];

for (const v of additionalVendors) {
  await db.collection("vendors").updateOne(
    { email: v.email },
    { $set: v },
    { upsert: true }
  );
}

// 3. Fix subscription_requests storeId
await db.collection("subscription_requests").updateOne(
  { _id: "req_vastra_pro" },
  {
    $set: {
      storeId: "store_0103",
      storeName: "Vastra Heritage Boutique",
    },
  }
);

// 4. Ensure admin_notifications has a sample notification if empty
const notifCount = await db.collection("admin_notifications").countDocuments();
if (notifCount === 0) {
  await db.collection("admin_notifications").insertOne({
    _id: "notif_sub_req_01",
    type: "subscription_request",
    title: "New Subscription Request",
    message: "Vastra Heritage Boutique requested upgrade to Enterprise & Agri-Hub Pro",
    read: false,
    link: "/admin/subscriptions",
    createdAt: now,
  });
}

console.log("Database seed data fixed successfully!");

const allVendors = await db.collection("vendors").find().toArray();
console.log("Current Vendors:", allVendors.map(v => ({ email: v.email, storeId: v.storeId, status: v.status })));

await mongoose.disconnect();
