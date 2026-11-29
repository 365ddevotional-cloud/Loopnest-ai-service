import multilingual from "../shared/multilingual-releases.json";
import original from "../client/src/data/ministry-shop-catalog.json";
import descriptions from "../client/src/data/ministry-shop-content.json";
import { sql } from "drizzle-orm";
import { db } from "./db";

export type ShopCatalogProduct = Omit<(typeof original)[number], "postedAt"> & { postedAt?: string } & {
  description?: string; author?: string; lyrics?: string;
  previewTitle?: string; previewText?: string; previewEnding?: string;
  artworkUrl?: string; coverKey?: string; published?: boolean; useBasePrice?: boolean;
};

export async function getShopCatalog(includeDrafts = false): Promise<ShopCatalogProduct[]> {
  const { rows } = await db.execute<{ id: string; payload: ShopCatalogProduct; published: boolean }>(sql`
    SELECT id, payload, published FROM ministry_shop_managed_products
  `);
  const products = new Map<string, ShopCatalogProduct>(original.map(item => [item.id, {
    ...item, description: (descriptions as Record<string, string[]>)[item.id]?.join("\n\n"), published: true,
  }]));
  if (includeDrafts) for (const release of multilingual) {
    products.set(release.id, { id: release.id, title: release.title, kind: "Music", author: "SpiritTone Records",
      sourcePrice: "$1.49", useBasePrice: false, packageFormat: "zip", requiredFileCount: 1,
      spiritToneSlug: release.slug, lyrics: release.lyrics, description: release.description, published: false });
  }
  for (const row of rows) {
    const originalPostedAt = products.get(row.id)?.postedAt;
    products.delete(row.id);
    if (row.published || includeDrafts) products.set(row.id, {
      ...row.payload, postedAt: originalPostedAt ?? row.payload.postedAt, id: row.id, published: row.published,
      artworkUrl: row.payload.coverKey ? `/api/ministry-shop/art/${row.id}` : undefined,
    });
  }
  return [...products.values()];
}

export async function getShopProduct(id: string, includeDrafts = false) {
  return (await getShopCatalog(includeDrafts)).find(item => item.id === id);
}

