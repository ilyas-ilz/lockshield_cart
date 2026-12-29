import { routeStaff } from "@/server/staff";
/** Blank price-file template. The headers are exactly the ones the price import
    (Products → Update prices from a file) reads: match by ID or Part number, an
    empty price changes nothing, "ask" removes a price, In stock is yes or no.
    No example row: a made-up row would fail or, worse, match a real product.
    Part number, brand, specs, photos and stock quantities have no bulk import;
    those are fixed on each product (the filtered lists link straight to them). */
export async function GET() {
  const s = await routeStaff("catalogue");
  if (!s) return new Response("Sign in as catalogue or admin first.", { status: 401 });
  return new Response("ID,Part number,Price,Old price,In stock\r\n", {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": 'attachment; filename="lockshield-price-template.csv"',
      "Cache-Control": "private, no-store",
    },
  });
}
