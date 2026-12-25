import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

async function main() {
  console.log("Resetting and seeding Ilentine Beltin Filtec (IBF) clean client database...");

  // Clean existing records so the handover DB contains no sample products, orders, or extra accounts
  await prisma.webhookEvent.deleteMany();
  await prisma.uploadedAsset.deleteMany();
  await prisma.inventoryReservation.deleteMany();
  await prisma.cartItem.deleteMany();
  await prisma.cart.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.quoteInquiry.deleteMany();
  await prisma.b2BPriceTier.deleteMany();
  await prisma.productImage.deleteMany();
  await prisma.productVariant.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.b2BProfile.deleteMany();
  await prisma.address.deleteMany();
  await prisma.user.deleteMany();

  const adminHash = await bcrypt.hash("Admin@1234", 10);
  const buyerHash = await bcrypt.hash("Buyer@1234", 10);
  const b2bHash = await bcrypt.hash("Business@1234", 10);

  await prisma.storeConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      defaultGstRate: 18,
      razorpayEnabled: false,
      updatedBy: "admin@ibf.in",
    },
    update: {
      defaultGstRate: 18,
      razorpayEnabled: false,
      updatedBy: "admin@ibf.in",
    },
  });

  // Only the 3 demo accounts shown behind Ctrl + M on /login:
  // 1. IBF Admin
  const admin = await prisma.user.create({
    data: {
      name: "Aarav Deshmukh",
      email: "admin@ibf.in",
      passwordHash: adminHash,
      phone: "+91 98200 11223",
      role: "ADMIN",
      b2bStatus: "NONE",
    },
  });

  // 2. B2C Retail Buyer
  await prisma.user.create({
    data: {
      name: "Maya Kulkarni",
      email: "maya.b2c@ibf.in",
      passwordHash: buyerHash,
      phone: "+91 98111 44556",
      role: "CUSTOMER_B2C",
      b2bStatus: "NONE",
      addresses: {
        create: [
          {
            label: "Home (Pune)",
            type: "SHIPPING",
            fullName: "Maya Kulkarni",
            phone: "+91 98111 44556",
            line1: "14 Prabhat Road, Deccan Gymkhana",
            city: "Pune",
            stateName: "Maharashtra",
            stateCode: "27",
            postalCode: "411004",
            isDefault: true,
          },
        ],
      },
    },
  });

  // 3. Approved B2B Wholesale Buyer
  await prisma.user.create({
    data: {
      name: "Rohan Verma",
      email: "procurement@sapphirehospitality.in",
      passwordHash: b2bHash,
      phone: "+91 98765 22334",
      role: "BUSINESS_B2B",
      b2bStatus: "APPROVED",
      b2bProfile: {
        create: {
          companyName: "Sapphire Hospitality & Laundromats LLP",
          gstin: "27AABCS4412F1Z3",
          stateCode: "27",
          contactName: "Rohan Verma",
          contactPhone: "+91 98765 22334",
          reviewNotes: "GSTIN & trade license verified.",
          reviewedAt: new Date(),
          reviewedById: admin.id,
        },
      },
      addresses: {
        create: [
          {
            label: "Mumbai HQ Billing",
            type: "BILLING",
            fullName: "Sapphire Hospitality & Laundromats LLP",
            phone: "+91 98765 22334",
            line1: "Suite 304, Ballard Estate",
            city: "Mumbai",
            stateName: "Maharashtra",
            stateCode: "27",
            postalCode: "400001",
            isDefault: true,
          },
          {
            label: "Ahmedabad Central Laundry Plant",
            type: "SHIPPING",
            fullName: "Rohan Verma",
            phone: "+91 98765 22334",
            line1: "Plot 19, Naroda Industrial Estate",
            city: "Ahmedabad",
            stateName: "Gujarat",
            stateCode: "24",
            postalCode: "382330",
            isDefault: true,
          },
        ],
      },
    },
  });

  // Base Categories so Admin can immediately add products under each category
  const categoriesData = [
    {
      name: "Laundry & Cloth Liquids",
      slug: "laundry-care",
      description:
        "Cloth washing liquids, color-lock detergents, and fabric conditioners.",
      sortOrder: 1,
    },
    {
      name: "Dish & Kitchen Care",
      slug: "dish-kitchen-care",
      description:
        "Dishwashing liquids, commercial dishwash concentrates, and kitchen degreasers.",
      sortOrder: 2,
    },
    {
      name: "Floor & Surface Cleaners",
      slug: "surface-sanitization",
      description:
        "Floor cleaning liquids, pine disinfectants, and multi-surface glass cleaners.",
      sortOrder: 3,
    },
  ];

  for (const c of categoriesData) {
    await prisma.category.create({ data: c });
  }

  // Default Editable Footer Policy Pages
  const policies = [
    {
      slug: "terms",
      title: "Terms & Conditions",
      content: `## 1. Dual B2C & B2B Commerce Terms
Ilentine Beltin Filtec (IBF) operates both direct-to-consumer retail sales and GST-registered B2B wholesale supply under these Terms.

## 2. Wholesale Account Eligibility & MOQ
Approved B2B accounts must maintain an active Indian GSTIN. Minimum Order Quantities (MOQ) apply per pack size for wholesale tier pricing.

## 3. Pricing, Taxes & Order Snapshots
All prices are calculated server-side in INR. Applicable Indian GST (CGST/SGST or IGST) is itemized on every tax invoice.

## 4. Safe Chemical Handling & Storage
Store sealed HDPE jerrycans and commercial drums upright in a cool, dry area away from direct heat.`,
    },
    {
      slug: "privacy",
      title: "Privacy Policy",
      content: `## Data We Collect
Ilentine Beltin Filtec (IBF) collects account contact details, delivery/pickup details, and—for B2B buyers—GSTIN and business verification records solely to fulfill orders and issue compliant GST tax invoices.`,
    },
    {
      slug: "shipping",
      title: "Shipping & Store Pickup Policy",
      content: `## Store Pickup & Dispatch
- **Store Pickup:** Present your unique Order ID at the IBF counter within 7 days to pay and collect your order.
- **Dispatched Orders:** Packed in induction-sealed leak-proof containers prior to dispatch.`,
    },
    {
      slug: "returns",
      title: "Returns, Leakage Claims & Quality Guarantee",
      content: `## Transit Leakage or Seal Damage
Report transit leakage or damaged jerrycans within 48 hours of delivery or pickup with your Tax Invoice for replacement or GST credit note.

## Batch Quality Assurance
Every IBF liquid formulation is quality-tested for active surfactant strength and pH balance.`,
    },
  ];

  for (const pol of policies) {
    await prisma.policyPage.upsert({
      where: { slug: pol.slug },
      update: { title: pol.title, content: pol.content, updatedBy: admin.email },
      create: {
        slug: pol.slug,
        title: pol.title,
        content: pol.content,
        updatedBy: admin.email,
      },
    });
  }

  try {
    fs.rmSync(path.join(process.cwd(), ".next", "cache", "fetch-cache"), {
      recursive: true,
      force: true,
    });
  } catch {
    // ignore if .next/cache does not exist
  }

  console.log("Clean IBF handover seed complete (0 products, 3 accounts):", {
    admin: admin.email,
    b2cUser: "maya.b2c@ibf.in",
    b2bApproved: "procurement@sapphirehospitality.in",
  });
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
