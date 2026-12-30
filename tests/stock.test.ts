import { describe, expect, it } from "vitest";
import { matches, normCode, parsePrice, parseTable, rowsFromTable, toCsv } from "@/lib/stock/core";
import { signShopSession, verifyShopSession } from "@/lib/stock/session";
import { signSession, verifySession } from "@/lib/session";

describe("stock : import depuis Excel / CSV", () => {
  it("lit un collage Excel (tabulations) avec des titres en français", () => {
    const t = "Réf.\tDésignation\tMarque\tQté\tStock mini\tEmplacement\tPrix\n0 986 494 527\tPlaquettes avant\tBosch\t4\t2\tB3\t39,90\n\t\t\t\t\t\t\nOC90\tFiltre à huile\tMahle\t12\t\tA1\t8.5";
    const { rows, mapped } = rowsFromTable(parseTable(t));
    expect(mapped).toEqual(expect.arrayContaining(["reference", "name", "brand", "quantity", "minQuantity", "location", "price"]));
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ reference: "0 986 494 527", name: "Plaquettes avant", brand: "Bosch", quantity: 4, minQuantity: 2, location: "B3", price: 3990 });
    expect(rows[1]).toMatchObject({ reference: "OC90", quantity: 12, minQuantity: 0, price: 850 });
  });
  it("lit un CSV Excel français (point-virgule, guillemets, EAN)", () => {
    const t = '\uFEFFCode EAN;Désignation;Quantité\r\n4047024123456;"Huile 5W30; 5 L";3\r\n';
    const { rows } = rowsFromTable(parseTable(t));
    expect(rows[0]).toMatchObject({ barcode: "4047024123456", name: "Huile 5W30; 5 L", quantity: 3 });
  });
  it("comprend les prix et codes saisis à la main", () => {
    expect(parsePrice("1 250,00 €")).toBe(125000);
    expect(parsePrice("12.5")).toBe(1250);
    expect(parsePrice("")).toBe(0);
    expect(normCode(" oc 90 ")).toBe("OC90");
  });
  it("l'export se réimporte à l'identique", () => {
    const item = { barcode: "123", reference: "R-1", name: 'Disque "sport"', brand: "ATE", category: "Freinage", location: "C2", quantity: 5, minQuantity: 1, price: 4590, supplier: "Grossiste" };
    const { rows } = rowsFromTable(parseTable(toCsv([item])));
    expect(rows[0]).toEqual(item);
  });
});

describe("stock : recherche", () => {
  const it1 = { barcode: "4047024123456", reference: "0 986 494 527", name: "Plaquettes de frein avant", brand: "Bosch", location: "B3", category: "Freinage" };
  it("trouve une référence tapée sans espaces ni tirets, ou des mots du nom", () => {
    expect(matches(it1, "0986494527")).toBe(true);
    expect(matches(it1, "0986-494-527")).toBe(true);
    expect(matches(it1, "plaquettes bosch")).toBe(true);
    expect(matches(it1, "disque")).toBe(false);
  });
});

describe("stock : sécurité des sessions", () => {
  it("une session magasin ne vaut jamais une session admin (et inversement)", async () => {
    process.env.AUTH_SECRET = "x".repeat(40);
    const shop = await signShopSession("shop_1", 3);
    expect(await verifyShopSession(shop)).toEqual({ shopId: "shop_1", version: 3 });
    expect(await verifySession(shop)).toBeNull();
    const admin = await signSession({ sub: "u1", email: "a@b.c", name: "A" });
    expect(await verifyShopSession(admin)).toBeNull();
  });
});
