import { PrismaClient } from "@prisma/client";
import bcrypt from "bcryptjs";
import fs from "fs";
import path from "path";

const prisma = new PrismaClient();

async function main() {
  console.log("Resetting and seeding Ilentine Beltin Filtec (IBF) database...");

  // Clean old sample/test records so the catalog reflects IBF cleanly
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

  // 1. Users (Admin, B2C Retail, Approved B2B, Pending B2B)
  const adminHash = await bcrypt.hash("Admin@1234", 10);
  const buyerHash = await bcrypt.hash("Buyer@1234", 10);
  const b2bHash = await bcrypt.hash("Business@1234", 10);

  await prisma.storeConfig.upsert({
    where: { id: "default" },
    create: {
      id: "default",
      defaultGstRate: 18,
      updatedBy: "admin@ibf.in",
    },
    update: {
      defaultGstRate: 18,
      updatedBy: "admin@ibf.in",
    },
  });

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
          {
            label: "Bengaluru Apartment",
            type: "SHIPPING",
            fullName: "Maya Kulkarni",
            phone: "+91 98111 44556",
            line1: "88 Indiranagar 12th Main",
            city: "Bengaluru",
            stateName: "Karnataka",
            stateCode: "29",
            postalCode: "560038",
            isDefault: false,
          },
        ],
      },
    },
  });

  const b2bApproved = await prisma.user.create({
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

  await prisma.user.create({
    data: {
      name: "Kavya Menon",
      email: "supply@coastalhotels.in",
      passwordHash: b2bHash,
      phone: "+91 94430 88991",
      role: "BUSINESS_B2B",
      b2bStatus: "PENDING",
      b2bProfile: {
        create: {
          companyName: "Coastal Hotels & Catering Pvt. Ltd.",
          gstin: "29AABCC8821M1Z8",
          stateCode: "29",
          contactName: "Kavya Menon",
          contactPhone: "+91 94430 88991",
        },
      },
      addresses: {
        create: [
          {
            label: "Bengaluru Office",
            type: "BILLING",
            fullName: "Coastal Hotels & Catering Pvt. Ltd.",
            phone: "+91 94430 88991",
            line1: "21 Cunningham Road",
            city: "Bengaluru",
            stateName: "Karnataka",
            stateCode: "29",
            postalCode: "560052",
            isDefault: true,
          },
        ],
      },
    },
  });

  // 2. Categories
  const categoriesData = [
    {
      name: "Laundry & Cloth Liquids",
      slug: "laundry-care",
      description:
        "Bio-enzyme cloth washing liquids, color-lock detergents, and fabric conditioners in 1L, 5L, 10L, and 20L commercial packs.",
      sortOrder: 1,
    },
    {
      name: "Dish & Kitchen Care",
      slug: "dish-kitchen-care",
      description:
        "High-sudsing dishwashing liquids, commercial dishwash concentrates, and food-safe kitchen degreasers for home & HORECA kitchens.",
      sortOrder: 2,
    },
    {
      name: "Floor & Surface Cleaners",
      slug: "surface-sanitization",
      description:
        "Disinfectant pine floor liquids and ammonia-free glass & multi-surface cleaners engineered for bulk facility supply.",
      sortOrder: 3,
    },
  ];

  const categories: Record<string, string> = {};
  for (const c of categoriesData) {
    const record = await prisma.category.create({ data: c });
    categories[c.slug] = record.id;
  }

  // 3. 8 IBF Liquid Products (5L, 10L, 20L packs + 1L trial where applicable)
  const productsData = [
    {
      slug: "ibf-cloth-wash-pro",
      title: "IBF Pro-Enzyme Cloth Washing Liquid",
      subtitle: "Low-foam front & top-load laundry liquid in 1L, 5L, 10L & 20L packs",
      categorySlug: "laundry-care",
      b2cPricePaise: 98000, // 5L base reference
      b2bBasePricePaise: 76000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "34029011",
      sustainabilityNote:
        "Phosphate-free biodegradable surfactants, safe for greywater recycling and sensitive skin.",
      description:
        "Formulated by Ilentine Beltin Filtec (IBF) for both domestic machines and commercial hotel laundries. Triple-protease and amylase enzymes lift collar grime, oil, and food stains at 30°C without harsh caustic soda.",
      materialsSpec:
        "Active Surfactant Matter: 18% plant-derived non-ionic & anionic blend. Enzyme complex: Protease, Amylase, Cellulase. pH (1% soln): 7.2–7.8.",
      careSpec:
        "Dosage: 40ml for regular 6kg load; 60ml for heavily soiled commercial linen. Store jerrycans sealed away from direct sunlight.",
      originSpec:
        "Formulated & bottled in India by Ilentine Beltin Filtec (IBF) ISO-9001 facility.",
      variants: [
        { sku: "IBF-CWL-1L", size: "1 Liter", color: "Fresh Alpine", packSize: "1 L Bottle", stock: 240, b2cPriceOverridePaise: 24000, b2bPriceOverridePaise: 18500, retailMaxQtyOverride: 11, moqOverride: 12 },
        { sku: "IBF-CWL-5L", size: "5 Liter", color: "Fresh Alpine", packSize: "5 L Jerrycan", stock: 160, b2cPriceOverridePaise: 98000, b2bPriceOverridePaise: 76000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-CWL-10L", size: "10 Liter", color: "Fresh Alpine", packSize: "10 L Jerrycan", stock: 95, b2cPriceOverridePaise: 184000, b2bPriceOverridePaise: 142000, retailMaxQtyOverride: 3, moqOverride: 4 },
        { sku: "IBF-CWL-20L", size: "20 Liter", color: "Fresh Alpine", packSize: "20 L Commercial Drum", stock: 60, b2cPriceOverridePaise: 345000, b2bPriceOverridePaise: 265000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 76000, discountPercent: 0, label: "1–9 packs (Base Wholesale)" },
        { minQty: 10, maxQty: 49, unitPricePaise: 68400, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 62300, discountPercent: 18, label: "50+ packs (-18%)" },
      ],
    },
    {
      slug: "ibf-color-care-laundry",
      title: "IBF Color-Lock Gentle Cloth Wash",
      subtitle: "Dye-transfer shield laundry liquid in 5L, 10L & 20L bulk packs",
      categorySlug: "laundry-care",
      b2cPricePaise: 105000,
      b2bBasePricePaise: 82000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "34029011",
      sustainabilityNote:
        "Zero chlorine bleach or optical harshness; extends garment color vibrancy across 50+ industrial wash cycles.",
      description:
        "Engineered for dark cottons, hospital scrubs, uniform programs, and delicate blends. Anti-redeposition polymers suspend loose dye in the wash liquor so bright colors never dull.",
      materialsSpec:
        "Surfactants: 16% biodegradable coco-glucoside blend with PVP dye-transfer inhibitor. pH: 7.0 neutral.",
      careSpec: "Use 35–45ml per 6kg load. Compatible with automatic dosing pumps.",
      originSpec: "Manufactured in Maharashtra by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-CCL-5L", size: "5 Liter", color: "Lavender Mist", packSize: "5 L Jerrycan", stock: 120, b2cPriceOverridePaise: 105000, b2bPriceOverridePaise: 82000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-CCL-10L", size: "10 Liter", color: "Lavender Mist", packSize: "10 L Jerrycan", stock: 75, b2cPriceOverridePaise: 198000, b2bPriceOverridePaise: 154000, retailMaxQtyOverride: 3, moqOverride: 4 },
        { sku: "IBF-CCL-20L", size: "20 Liter", color: "Lavender Mist", packSize: "20 L Commercial Drum", stock: 45, b2cPriceOverridePaise: 372000, b2bPriceOverridePaise: 289000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 82000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 73800, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 67200, discountPercent: 18, label: "50+ packs (-18%)" },
      ],
    },
    {
      slug: "ibf-silk-softener",
      title: "IBF Botanical Fabric Conditioner",
      subtitle: "Cationic micro-emulsion softener in 1L, 5L & 20L packs",
      categorySlug: "laundry-care",
      b2cPricePaise: 84000,
      b2bBasePricePaise: 65000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "38099190",
      sustainabilityNote:
        "Plant-esterquat conditioning base free from animal tallow and heavy silicones.",
      description:
        "Leaves hotel towels, linens, and daily wear noticeably softer with reduced static cling and faster tumble-dry times—cutting laundry energy use by up to 15%.",
      materialsSpec:
        "Active: 6.5% biodegradable esterquat with encapsulated botanical fragrance.",
      careSpec: "Add 25ml in final rinse cycle. Do not pour directly onto dry fabrics.",
      originSpec: "Manufactured by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-BFC-1L", size: "1 Liter", color: "Cotton Blossom", packSize: "1 L Bottle", stock: 190, b2cPriceOverridePaise: 21000, b2bPriceOverridePaise: 16000, retailMaxQtyOverride: 11, moqOverride: 12 },
        { sku: "IBF-BFC-5L", size: "5 Liter", color: "Cotton Blossom", packSize: "5 L Jerrycan", stock: 110, b2cPriceOverridePaise: 84000, b2bPriceOverridePaise: 65000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-BFC-20L", size: "20 Liter", color: "Cotton Blossom", packSize: "20 L Commercial Drum", stock: 50, b2cPriceOverridePaise: 299000, b2bPriceOverridePaise: 232000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 65000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 58500, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 53300, discountPercent: 18, label: "50+ packs (-18%)" },
      ],
    },
    {
      slug: "ibf-citrus-dish-gel",
      title: "IBF Citrus-Active Dishwashing Liquid",
      subtitle: "High-foam grease-cutting dish liquid in 1L, 5L, 10L & 20L packs",
      categorySlug: "dish-kitchen-care",
      b2cPricePaise: 79000,
      b2bBasePricePaise: 61000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "34029091",
      sustainabilityNote:
        "100% phosphate-free with natural lemon-peel terpenes and aloe hand-care emollients.",
      description:
        "Cuts through burnt ghee, masala oils, and baked-on residues with a single teaspoon diluted in water. Gentle on hands for daily household sinks and busy canteen wash stations.",
      materialsSpec:
        "19% Active anionic/amphoteric surfactant gel with cold-pressed citrus oil. pH: 6.8–7.2.",
      careSpec: "Dilute 10ml in 200ml water or apply directly to wet scrub sponge.",
      originSpec: "Formulated & packed by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-CDG-1L", size: "1 Liter", color: "Lemon Zest", packSize: "1 L Bottle", stock: 260, b2cPriceOverridePaise: 19000, b2bPriceOverridePaise: 14500, retailMaxQtyOverride: 11, moqOverride: 12 },
        { sku: "IBF-CDG-5L", size: "5 Liter", color: "Lemon Zest", packSize: "5 L Jerrycan", stock: 180, b2cPriceOverridePaise: 79000, b2bPriceOverridePaise: 61000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-CDG-10L", size: "10 Liter", color: "Lemon Zest", packSize: "10 L Jerrycan", stock: 100, b2cPriceOverridePaise: 148000, b2bPriceOverridePaise: 115000, retailMaxQtyOverride: 3, moqOverride: 4 },
        { sku: "IBF-CDG-20L", size: "20 Liter", color: "Lemon Zest", packSize: "20 L Commercial Drum", stock: 65, b2cPriceOverridePaise: 279000, b2bPriceOverridePaise: 215000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 61000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 54900, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 48800, discountPercent: 20, label: "50+ packs (-20%)" },
      ],
    },
    {
      slug: "ibf-heavy-grease-dishwash",
      title: "IBF Commercial Dishwash Concentrate",
      subtitle: "1:10 ultra-concentrated dish liquid for hotels & cloud kitchens",
      categorySlug: "dish-kitchen-care",
      b2cPricePaise: 92000,
      b2bBasePricePaise: 71000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "34029091",
      sustainabilityNote:
        "High-concentration formula reduces plastic packaging waste by 70% per liter of wash solution.",
      description:
        "Built for commercial three-compartment sinks, catering vessels, and high-turnover restaurant kitchens. Cuts heavy carbonized fats rapidly and rinses spotless with zero soapy film.",
      materialsSpec:
        "28% active surfactant concentrate with chelating agents for hard-water performance up to 450 ppm TDS.",
      careSpec: "Dilute 1 part IBF Concentrate with 8–10 parts clean water before dispensing.",
      originSpec: "Manufactured by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-HDW-5L", size: "5 Liter", color: "Lime Mint", packSize: "5 L Jerrycan", stock: 130, b2cPriceOverridePaise: 92000, b2bPriceOverridePaise: 71000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-HDW-10L", size: "10 Liter", color: "Lime Mint", packSize: "10 L Jerrycan", stock: 90, b2cPriceOverridePaise: 174000, b2bPriceOverridePaise: 134000, retailMaxQtyOverride: 3, moqOverride: 4 },
        { sku: "IBF-HDW-20L", size: "20 Liter", color: "Lime Mint", packSize: "20 L Commercial Drum", stock: 55, b2cPriceOverridePaise: 328000, b2bPriceOverridePaise: 252000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 71000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 63900, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 56800, discountPercent: 20, label: "50+ packs (-20%)" },
      ],
    },
    {
      slug: "ibf-kitchen-degreaser",
      title: "IBF Food-Safe Kitchen Degreaser Liquid",
      subtitle: "Alkaline chimney, hood & stainless worktop degreaser (5L–20L)",
      categorySlug: "dish-kitchen-care",
      b2cPricePaise: 112000,
      b2bBasePricePaise: 86000,
      gstRatePercent: 18,
      retailMaxQty: 3,
      moq: 4,
      hsnCode: "34029099",
      sustainabilityNote:
        "Solvent-free low-VOC aqueous formula safe for enclosed commercial kitchens.",
      description:
        "Emulsifies baked-on kitchen exhaust grease, deep-fryer splashes, and stainless-steel prep surfaces in under 3 minutes without caustic fumes.",
      materialsSpec:
        "Alkaline builder + non-ionic surfactant wetting system. Non-corrosive on SS-304 stainless steel.",
      careSpec: "Spray or wipe diluted 1:5; dwell 2 minutes and rinse with potable water.",
      originSpec: "Manufactured by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-KDG-5L", size: "5 Liter", color: "Clear Amber", packSize: "5 L Jerrycan", stock: 95, b2cPriceOverridePaise: 112000, b2bPriceOverridePaise: 86000, retailMaxQtyOverride: 3, moqOverride: 4 },
        { sku: "IBF-KDG-10L", size: "10 Liter", color: "Clear Amber", packSize: "10 L Jerrycan", stock: 65, b2cPriceOverridePaise: 210000, b2bPriceOverridePaise: 162000, retailMaxQtyOverride: 2, moqOverride: 3 },
        { sku: "IBF-KDG-20L", size: "20 Liter", color: "Clear Amber", packSize: "20 L Commercial Drum", stock: 35, b2cPriceOverridePaise: 395000, b2bPriceOverridePaise: 304000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 86000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 77400, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 70500, discountPercent: 18, label: "50+ packs (-18%)" },
      ],
    },
    {
      slug: "ibf-pine-floor-cleaner",
      title: "IBF Pine-Fresh Disinfectant Floor Liquid",
      subtitle: "Marble, vitrified tile & hospital-grade surface cleaner (5L–20L)",
      categorySlug: "surface-sanitization",
      b2cPricePaise: 69000,
      b2bBasePricePaise: 53000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "38089400",
      sustainabilityNote:
        "BKC-balanced neutral-pH cleaner safe for Italian marble, granite, and sealed hardwood.",
      description:
        "Eliminates 99.9% of common surface bacteria while leaving a crisp natural pine fragrance and zero sticky mop residue.",
      materialsSpec:
        "Quaternary ammonium disinfectant (BKC 2.5%) + natural pine oil emulsion.",
      careSpec: "Mix 25ml in 4L mop bucket for daily sanitization.",
      originSpec: "Manufactured by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-PFC-5L", size: "5 Liter", color: "Alpine Pine", packSize: "5 L Jerrycan", stock: 190, b2cPriceOverridePaise: 69000, b2bPriceOverridePaise: 53000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-PFC-10L", size: "10 Liter", color: "Alpine Pine", packSize: "10 L Jerrycan", stock: 110, b2cPriceOverridePaise: 129000, b2bPriceOverridePaise: 99000, retailMaxQtyOverride: 3, moqOverride: 4 },
        { sku: "IBF-PFC-20L", size: "20 Liter", color: "Alpine Pine", packSize: "20 L Commercial Drum", stock: 70, b2cPriceOverridePaise: 242000, b2bPriceOverridePaise: 186000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 53000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 47700, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 42400, discountPercent: 20, label: "50+ packs (-20%)" },
      ],
    },
    {
      slug: "ibf-crystal-glass-cleaner",
      title: "IBF Streak-Free Glass & Multi-Surface Liquid",
      subtitle: "Ammonia-free quick-dry glass & mirror liquid in 1L, 5L & 20L packs",
      categorySlug: "surface-sanitization",
      b2cPricePaise: 64000,
      b2bBasePricePaise: 49000,
      gstRatePercent: 18,
      retailMaxQty: 4,
      moq: 5,
      hsnCode: "34029099",
      sustainabilityNote:
        "Ammonia-free, low-odor bio-solvent safe for tinted architectural glass and glossy laminates.",
      description:
        "Evaporates rapidly without rainbow streaks on storefront glass, office partitions, mirrors, and stainless elevator doors.",
      materialsSpec:
        "Isopropyl bio-solvent blend + anti-static surfactant polymer.",
      careSpec: "Spray lightly onto glass or microfiber cloth and buff dry.",
      originSpec: "Manufactured by Ilentine Beltin Filtec (IBF).",
      variants: [
        { sku: "IBF-CGC-1L", size: "1 Liter", color: "Glacier Blue", packSize: "1 L Trigger Refill", stock: 220, b2cPriceOverridePaise: 18000, b2bPriceOverridePaise: 13500, retailMaxQtyOverride: 11, moqOverride: 12 },
        { sku: "IBF-CGC-5L", size: "5 Liter", color: "Glacier Blue", packSize: "5 L Jerrycan", stock: 140, b2cPriceOverridePaise: 64000, b2bPriceOverridePaise: 49000, retailMaxQtyOverride: 4, moqOverride: 5 },
        { sku: "IBF-CGC-20L", size: "20 Liter", color: "Glacier Blue", packSize: "20 L Bulk Drum", stock: 50, b2cPriceOverridePaise: 228000, b2bPriceOverridePaise: 175000, retailMaxQtyOverride: 1, moqOverride: 2 },
      ],
      tiers: [
        { minQty: 1, maxQty: 9, unitPricePaise: 49000, discountPercent: 0, label: "1–9 packs" },
        { minQty: 10, maxQty: 49, unitPricePaise: 44100, discountPercent: 10, label: "10–49 packs (-10%)" },
        { minQty: 50, maxQty: null, unitPricePaise: 39200, discountPercent: 20, label: "50+ packs (-20%)" },
      ],
    },
  ];

  const productImagesBySlug: Record<string, string[]> = {
    "ibf-cloth-wash-pro": [
      "/images/products/real/pink-5l-1.jpg",
      "/images/products/real/pink-5l-2.jpg",
      "/images/products/real/pink-5l-3.jpg",
      "/images/products/real/pink-5l-4.jpg",
      "/images/products/real/pink-5l-5.jpg",
      "/images/products/real/pink-10l-2.jpg",
      "/images/products/real/pack-10x1l-2.jpg",
    ],
    "ibf-color-care-laundry": [
      "/images/products/real/classic-3l-1.jpg",
      "/images/products/real/blue-matic-2.jpg",
      "/images/products/real/blue-matic-3.jpg",
      "/images/products/real/blue-matic-4.jpg",
      "/images/products/real/classic-3l-2.jpg",
    ],
    "ibf-silk-softener": [
      "/images/products/real/soft-conditioner-1.jpg",
      "/images/products/real/soft-conditioner-2.jpg",
      "/images/products/real/blue-matic-4.jpg",
    ],
    "ibf-citrus-dish-gel": [
      "/images/products/real/dishwash-lemon-1.jpg",
      "/images/products/real/dishwash-lemon-2.jpg",
      "/images/products/real/dishwash-lemon-3.jpg",
      "/images/products/real/dishwash-lemon-4.jpg",
      "/images/products/real/dishwash-lemon-5.jpg",
    ],
    "ibf-heavy-grease-dishwash": [
      "/images/products/real/heavy-dishwash-1.jpg",
      "/images/products/real/heavy-dishwash-2.jpg",
      "/images/products/real/dishwash-lemon-5.jpg",
    ],
    "ibf-kitchen-degreaser": [
      "/images/products/real/degreaser-1.jpg",
      "/images/products/real/degreaser-2.jpg",
    ],
    "ibf-pine-floor-cleaner": [
      "/images/products/real/pine-floor-1.jpg",
      "/images/products/real/pine-floor-2.jpg",
    ],
    "ibf-crystal-glass-cleaner": [
      "/images/products/real/glass-cleaner-1.jpg",
      "/images/products/real/glass-cleaner-2.jpg",
    ],
  };

  const defaultHeroSlugs = new Set([
    "ibf-cloth-wash-pro",
    "ibf-citrus-dish-gel",
    "ibf-pine-floor-cleaner",
    "ibf-crystal-glass-cleaner",
  ]);

  let firstProductId = "";
  let firstVariantId = "";

  for (const p of productsData) {
    const gallery = productImagesBySlug[p.slug] ?? [
      "/images/products/real/pink-5l-1.jpg",
    ];
    const created = await prisma.product.create({
      data: {
        slug: p.slug,
        title: p.title,
        subtitle: p.subtitle,
        description: p.description,
        categoryId: categories[p.categorySlug]!,
        status: "ACTIVE",
        showInHero: defaultHeroSlugs.has(p.slug),
        b2cPricePaise: p.b2cPricePaise,
        b2bBasePricePaise: p.b2bBasePricePaise,
        gstRatePercent: p.gstRatePercent,
        retailMaxQty: p.retailMaxQty,
        moq: p.moq,
        hsnCode: p.hsnCode,
        sustainabilityNote: p.sustainabilityNote,
        materialsSpec: p.materialsSpec,
        careSpec: p.careSpec,
        originSpec: p.originSpec,
        images: {
          create: gallery.map((url, idx) => ({
            url,
            altText:
              idx === 0
                ? `${p.title} primary bottle pack`
                : `${p.title} view ${idx + 1}`,
            isPrimary: idx === 0,
            sortOrder: idx,
          })),
        },
        variants: {
          create: p.variants.map((v) => ({
            sku: v.sku,
            size: v.size,
            color: v.color,
            packSize: v.packSize,
            stock: v.stock,
            b2cPriceOverridePaise: v.b2cPriceOverridePaise,
            b2bPriceOverridePaise: v.b2bPriceOverridePaise,
            retailMaxQtyOverride: v.retailMaxQtyOverride,
            moqOverride: v.moqOverride,
          })),
        },
        b2bTiers: {
          create: p.tiers,
        },
      },
      include: { variants: true },
    });

    if (!firstProductId) firstProductId = created.id;
    if (!firstVariantId && created.variants[1]) {
      firstVariantId = created.variants[1].id; // 5L pack
    }
  }

  // 4. Policy Pages
  const policies = [
    {
      slug: "terms",
      title: "Terms & Conditions",
      content: `## 1. Dual B2C & B2B Commerce Terms
Ilentine Beltin Filtec (IBF) operates both direct-to-consumer retail sales and GST-registered B2B wholesale supply under these Terms.

## 2. Wholesale Account Eligibility & MOQ
Approved B2B accounts must maintain an active Indian GSTIN. Minimum Order Quantities (MOQ) apply per pack size (e.g. 5L, 10L, 20L) for wholesale tier pricing.

## 3. Pricing, Taxes & Order Snapshots
All prices are calculated server-side in INR. Applicable Indian GST (CGST/SGST for intra-state Maharashtra deliveries, IGST for inter-state deliveries) is itemized on every tax invoice.

## 4. Safe Chemical Handling & Storage
Store sealed HDPE jerrycans and commercial drums upright in a cool, dry area away from direct heat.`,
    },
    {
      slug: "privacy",
      title: "Privacy Policy",
      content: `## Data We Collect
Ilentine Beltin Filtec (IBF) collects account contact details, delivery addresses, and—for B2B buyers—GSTIN and business verification records solely to fulfill orders and issue compliant GST tax invoices.

## Payment Security
Card, UPI, and net-banking credentials are processed directly by Razorpay over PCI-DSS compliant TLS channels. IBF never stores raw payment instrument numbers.`,
    },
    {
      slug: "shipping",
      title: "Shipping & Bulk Freight Policy",
      content: `## Dispatch Timelines
- **B2C Retail Packs (1L–10L):** Dispatched in leak-proof induction-sealed cartons within 24–48 business hours.
- **B2B Bulk Jerrycans & 20L Drums:** Palletized commercial consignments ship via insured surface freight within 2–4 business days.

## Hazmat-Safe Leak-Proof Packaging
Every IBF cap is induction-sealed and tamper-evident prior to dispatch.`,
    },
    {
      slug: "returns",
      title: "Returns, Leakage Claims & Quality Guarantee",
      content: `## Transit Leakage or Seal Damage
Report transit leakage or damaged jerrycans within 48 hours of delivery with carton/batch photos for an immediate replacement dispatch or GST credit note.

## Batch Quality Assurance
Every IBF liquid formulation carries a traceable manufacturing batch code tested for active surfactant strength and pH balance.`,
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

  // 5. Sample Historical Order & Bulk Quote Inquiry
  if (firstProductId && firstVariantId) {
    await prisma.order.create({
      data: {
        orderNumber: "IBF-2026-0001",
        userId: b2bApproved.id,
        pricingMode: "B2B_WHOLESALE",
        status: "SHIPPED",
        paymentStatus: "CAPTURED",
        fulfillmentStatus: "SHIPPED",
        idempotencyKey: "seed-order-ibf-2026-0001",
        razorpayOrderId: "order_seed_ibf_99001122",
        razorpayPaymentId: "pay_seed_ibf_88001122",
        razorpaySignatureVerified: true,
        webhookVerified: true,
        sellerStateCode: "27",
        buyerStateCode: "24",
        taxType: "INTER_STATE",
        subtotalPaise: 684000,
        discountSavingsPaise: 296000,
        cgstPaise: 0,
        sgstPaise: 0,
        igstPaise: 123120,
        totalTaxPaise: 123120,
        grandTotalPaise: 807120,
        buyerCompanyName: "Sapphire Hospitality & Laundromats LLP",
        buyerGstin: "27AABCS4412F1Z3",
        shippingAddressJson: {
          fullName: "Rohan Verma",
          phone: "+91 98765 22334",
          line1: "Plot 19, Naroda Industrial Estate",
          city: "Ahmedabad",
          stateName: "Gujarat",
          stateCode: "24",
          postalCode: "382330",
          country: "India",
        },
        billingAddressJson: {
          fullName: "Sapphire Hospitality & Laundromats LLP",
          phone: "+91 98765 22334",
          line1: "Suite 304, Ballard Estate",
          city: "Mumbai",
          stateName: "Maharashtra",
          stateCode: "27",
          postalCode: "400001",
          country: "India",
        },
        trackingNumber: "SAFE-FRT-7741290",
        carrierName: "Safexpress Surface Freight",
        paidAt: new Date(Date.now() - 86400000 * 2),
        items: {
          create: [
            {
              productId: firstProductId,
              variantId: firstVariantId,
              productTitle: "IBF Pro-Enzyme Cloth Washing Liquid",
              variantLabel: "5 Liter / Fresh Alpine / 5 L Jerrycan",
              sku: "IBF-CWL-5L",
              quantity: 10,
              unitPricePaise: 68400,
              retailUnitPricePaise: 98000,
              appliedTierLabel: "Wholesale (10–49 packs (-10%))",
              gstRatePercent: 18,
              cgstPaise: 0,
              sgstPaise: 0,
              igstPaise: 123120,
              lineSubtotalPaise: 684000,
              lineTotalPaise: 807120,
            },
          ],
        },
      },
    });

    await prisma.quoteInquiry.create({
      data: {
        userId: b2bApproved.id,
        productId: firstProductId,
        variantId: firstVariantId,
        companyName: "Sapphire Hospitality & Laundromats LLP",
        contactEmail: "procurement@sapphirehospitality.in",
        contactPhone: "+91 98765 22334",
        requestedQty: 100,
        targetPricePaise: 240000,
        notes: "Monthly standing contract for 100 x 20L Commercial Drums across 4 hotel laundries.",
        status: "OPEN",
      },
    });
  }

  // Clear Next.js fetch-cache on disk if present so seeded IDs stay in sync
  try {
    fs.rmSync(path.join(process.cwd(), ".next", "cache", "fetch-cache"), {
      recursive: true,
      force: true,
    });
  } catch {
    // ignore if .next/cache does not exist
  }

  console.log("IBF seed complete:", {
    admin: admin.email,
    b2cUser: "maya.b2c@ibf.in",
    b2bApproved: b2bApproved.email,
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
