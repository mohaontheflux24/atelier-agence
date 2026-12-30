import { notFound } from "next/navigation";
import { shopByToken, shopSessionFor } from "@/lib/stock/auth";
import { loadShopData } from "@/app/actions/stock-shop";
import { PinLogin } from "@/components/stock/pin-login";
import { ShopApp } from "@/components/stock/shop-app";

export const dynamic = "force-dynamic";

export async function generateMetadata({ params }: { params: Promise<{ token: string }> }) {
  const shop = await shopByToken((await params).token);
  return { title: shop ? `Stock — ${shop.name}` : "Stock", robots: { index: false, follow: false } };
}

/** PUBLIC (lien privé + code PIN) — outil de stock d'un magasin client. Aucun accès à l'outil de l'agence. */
export default async function ShopStockPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const shop = await shopByToken(token);
  if (!shop) notFound();
  if (!(await shopSessionFor(shop.id))) return <PinLogin token={token} shopName={shop.name} />;
  const data = await loadShopData(token);
  return <ShopApp token={token} shopName={shop.name} initial={data} />;
}
