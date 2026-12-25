import { unstable_cache, revalidateTag } from "next/cache";
import { prisma } from "./prisma";

export const getCachedStoreConfig = unstable_cache(
  async () => {
    const config = await prisma.storeConfig.findUnique({
      where: { id: "default" },
    });
    return (
      config ?? {
        id: "default",
        defaultGstRate: 18,
        razorpayEnabled: true,
        shopPickupAddress: null as string | null,
        authoritySignatureUrl: null as string | null,
        updatedBy: null as string | null,
        createdAt: new Date(0),
        updatedAt: new Date(0),
      }
    );
  },
  ["ibf-store-config"],
  { tags: ["store-config"], revalidate: 300 }
);

export const getCachedCategories = unstable_cache(
  async () => {
    return prisma.category.findMany({
      orderBy: { sortOrder: "asc" },
    });
  },
  ["ibf-categories"],
  { tags: ["catalog"], revalidate: 300 }
);

export const getCachedActiveProducts = unstable_cache(
  async () => {
    const [config, products] = await Promise.all([
      prisma.storeConfig.findUnique({ where: { id: "default" } }),
      prisma.product.findMany({
        where: { status: "ACTIVE" },
        orderBy: { createdAt: "asc" },
        include: {
          category: true,
          images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
          variants: { orderBy: { createdAt: "asc" } },
          b2bTiers: { orderBy: { minQty: "asc" } },
        },
      }),
    ]);

    const globalGstRate = config?.defaultGstRate ?? 18;

    return products.map((p) => ({
      ...p,
      gstRatePercent: globalGstRate,
      variants: p.variants.map((v) => ({
        ...v,
        availableStock: Math.max(0, v.stock - v.reservedStock),
      })),
    }));
  },
  ["ibf-active-products"],
  { tags: ["catalog", "store-config"], revalidate: 300 }
);

export async function getCachedProductBySlug(slug: string) {
  const all = await getCachedActiveProducts();
  return all.find((p) => p.slug === slug) ?? null;
}

export const getCachedAllPolicies = unstable_cache(
  async () => {
    return prisma.policyPage.findMany({ orderBy: { slug: "asc" } });
  },
  ["ibf-policies"],
  { tags: ["policies"], revalidate: 600 }
);

export async function getCachedPolicyBySlug(slug: string) {
  const all = await getCachedAllPolicies();
  return all.find((p) => p.slug === slug) ?? null;
}

export const getCachedAdminCatalogData = unstable_cache(
  async () => {
    const [config, categories, products, pendingB2BCount, openQuotesCount, ordersCount] =
      await Promise.all([
        prisma.storeConfig.findUnique({ where: { id: "default" } }),
        prisma.category.findMany({ orderBy: { sortOrder: "asc" } }),
        prisma.product.findMany({
          orderBy: { updatedAt: "desc" },
          include: {
            category: true,
            images: { orderBy: [{ isPrimary: "desc" }, { sortOrder: "asc" }] },
            variants: { orderBy: { createdAt: "asc" } },
            b2bTiers: { orderBy: { minQty: "asc" } },
          },
        }),
        prisma.user.count({
          where: { role: "BUSINESS_B2B", b2bStatus: "PENDING" },
        }),
        prisma.quoteInquiry.count({ where: { status: "OPEN" } }),
        prisma.order.count(),
      ]);

    const defaultGstRate = config?.defaultGstRate ?? 18;
    const heroCount = products.filter((p) => p.showInHero).length;

    return {
      defaultGstRate,
      categories,
      products: products.map((p) => ({ ...p, gstRatePercent: defaultGstRate })),
      stats: {
        totalProducts: products.length,
        heroCount,
        pendingB2BCount,
        openQuotesCount,
        ordersCount,
      },
    };
  },
  ["ibf-admin-catalog"],
  {
    tags: ["catalog", "store-config", "admin-orders", "admin-b2b", "admin-quotes"],
    revalidate: 120,
  }
);

export const getCachedAdminOrders = unstable_cache(
  async () => {
    return prisma.order.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        user: { select: { id: true, name: true, email: true, role: true } },
        items: true,
      },
    });
  },
  ["ibf-admin-orders"],
  { tags: ["admin-orders"], revalidate: 120 }
);

export const getCachedAdminB2B = unstable_cache(
  async () => {
    return prisma.user.findMany({
      where: { role: "BUSINESS_B2B" },
      orderBy: [{ b2bStatus: "asc" }, { createdAt: "desc" }],
      select: {
        id: true,
        name: true,
        email: true,
        phone: true,
        b2bStatus: true,
        createdAt: true,
        b2bProfile: true,
        addresses: true,
      },
    });
  },
  ["ibf-admin-b2b"],
  { tags: ["admin-b2b"], revalidate: 120 }
);

export const getCachedAdminQuotes = unstable_cache(
  async () => {
    return prisma.quoteInquiry.findMany({
      orderBy: { createdAt: "desc" },
      include: {
        product: { select: { id: true, title: true, slug: true } },
      },
    });
  },
  ["ibf-admin-quotes"],
  { tags: ["admin-quotes"], revalidate: 120 }
);

export function invalidateCatalogCache() {
  revalidateTag("catalog");
}

export function invalidateStoreConfigCache() {
  revalidateTag("store-config");
  revalidateTag("catalog");
}

export function invalidatePoliciesCache() {
  revalidateTag("policies");
}

export function invalidateAdminOrdersCache() {
  revalidateTag("admin-orders");
}

export function invalidateAdminB2BCache() {
  revalidateTag("admin-b2b");
}

export function invalidateAdminQuotesCache() {
  revalidateTag("admin-quotes");
}
