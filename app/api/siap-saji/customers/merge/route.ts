import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function POST(req: NextRequest) {
  const client = await pool.connect();
  try {
    const body = await req.json();
    const sourceId = Number(body.source_customer_id);
    const targetId = Number(body.target_customer_id);

    if (!sourceId || !targetId) {
      return NextResponse.json(
        { error: "Customer sumber dan customer tujuan wajib dipilih." },
        { status: 400 }
      );
    }

    if (sourceId === targetId) {
      return NextResponse.json(
        { error: "Customer sumber dan customer tujuan tidak boleh sama." },
        { status: 400 }
      );
    }

    const checkRes = await client.query(
      "SELECT id, name, phone FROM customers WHERE id IN ($1, $2)",
      [sourceId, targetId]
    );

    const sourceCust = checkRes.rows.find((r) => Number(r.id) === sourceId);
    const targetCust = checkRes.rows.find((r) => Number(r.id) === targetId);

    if (!sourceCust) {
      return NextResponse.json({ error: "Customer sumber tidak ditemukan." }, { status: 404 });
    }
    if (!targetCust) {
      return NextResponse.json({ error: "Customer tujuan tidak ditemukan." }, { status: 404 });
    }

    await client.query("BEGIN");

    // 1. Pindahkan semua order history ke target customer
    const moveOrdersRes = await client.query(
      "UPDATE orders SET customer_id = $1 WHERE customer_id = $2",
      [targetId, sourceId]
    );

    // 2. Pindahkan saved addresses jika tabel customer_addresses ada
    const addrTableCheck = await client.query(
      "SELECT to_regclass('public.customer_addresses') AS tbl"
    );
    if (addrTableCheck.rows[0]?.tbl) {
      await client.query(
        "UPDATE customer_addresses SET customer_id = $1, is_default = false WHERE customer_id = $2",
        [targetId, sourceId]
      );
    }

    // 3. Hapus rfm_scores milik source customer jika ada
    const rfmTableCheck = await client.query(
      "SELECT to_regclass('public.rfm_scores') AS tbl"
    );
    if (rfmTableCheck.rows[0]?.tbl) {
      await client.query("DELETE FROM rfm_scores WHERE customer_id = $1", [sourceId]);
    }

    // 4. Hapus source customer
    await client.query("DELETE FROM customers WHERE id = $1", [sourceId]);

    await client.query("COMMIT");

    return NextResponse.json({
      message: `Berhasil menggabungkan "${sourceCust.name}" (${sourceCust.phone}) ke "${targetCust.name}" (${targetCust.phone}). ${moveOrdersRes.rowCount || 0} order dipindahkan.`,
      moved_orders: moveOrdersRes.rowCount || 0,
    });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Gagal merge customer:", error);
    return NextResponse.json({ error: error.message || "Gagal menggabungkan customer" }, { status: 500 });
  } finally {
    client.release();
  }
}
