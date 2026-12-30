import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function POST(req: NextRequest) {
  const client = await pool.connect();
  try {
    const body = await req.json();
    const sourceId = Number(body.source_product_id);
    const targetId = Number(body.target_product_id);

    if (!sourceId || !targetId) {
      return NextResponse.json(
        { error: "Produk sumber dan produk tujuan wajib dipilih." },
        { status: 400 }
      );
    }

    if (sourceId === targetId) {
      return NextResponse.json(
        { error: "Produk sumber dan produk tujuan tidak boleh sama." },
        { status: 400 }
      );
    }

    const checkRes = await client.query(
      "SELECT id, sku, name FROM products WHERE id IN ($1, $2)",
      [sourceId, targetId]
    );

    const sourceProd = checkRes.rows.find((r) => Number(r.id) === sourceId);
    const targetProd = checkRes.rows.find((r) => Number(r.id) === targetId);

    if (!sourceProd) {
      return NextResponse.json({ error: "Produk sumber tidak ditemukan." }, { status: 404 });
    }
    if (!targetProd) {
      return NextResponse.json({ error: "Produk tujuan tidak ditemukan." }, { status: 404 });
    }

    await client.query("BEGIN");

    // 1. Pindahkan semua historical order_items ke target product
    const moveItemsRes = await client.query(
      "UPDATE order_items SET product_id = $1 WHERE product_id = $2",
      [targetId, sourceId]
    );

    // 2. Pindahkan referensi lain jika tabelnya ada (misal recipes / product_channel_prices)
    const pcpTableCheck = await client.query(
      "SELECT to_regclass('public.product_channel_prices') AS tbl"
    );
    if (pcpTableCheck.rows[0]?.tbl) {
      await client.query("DELETE FROM product_channel_prices WHERE product_id = $1", [sourceId]);
    }

    const scheduleMenusCheck = await client.query(
      "SELECT to_regclass('public.schedule_menus') AS tbl"
    );
    if (scheduleMenusCheck.rows[0]?.tbl) {
      await client.query(
        "UPDATE schedule_menus SET product_id = $1 WHERE product_id = $2",
        [targetId, sourceId]
      );
    }

    // 3. Hapus source product
    await client.query("DELETE FROM products WHERE id = $1", [sourceId]);

    await client.query("COMMIT");

    return NextResponse.json({
      message: `Berhasil menggabungkan "${sourceProd.name}" (${sourceProd.sku || "-"}) ke "${targetProd.name}" (${targetProd.sku || "-"}). ${moveItemsRes.rowCount || 0} item order dipindahkan.`,
      moved_items: moveItemsRes.rowCount || 0,
    });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Gagal merge produk:", error);
    return NextResponse.json(
      { error: error.message || "Gagal menggabungkan produk" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
