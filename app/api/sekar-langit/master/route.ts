import { NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";
import { getSlSettings } from "@/lib/sekar-langit/settings";

export async function GET() {
  const client = await pool.connect();
  try {
    const [products, customers, kas, settings] = await Promise.all([
      client.query(
        `SELECT id, sku, name, description, price, status
         FROM products WHERE lini = $1 AND status = 'Aktif' ORDER BY name`,
        [SL_LINI]
      ),
      client.query(
        `SELECT id, name, phone, address FROM customers WHERE lini = $1 ORDER BY name`,
        [SL_LINI]
      ),
      client.query(
        `SELECT id, nama_rekening, jenis, no_rekening, nama_bank, is_payment_default
         FROM kas_bank WHERE lini = $1 AND is_active = true
         ORDER BY is_payment_default DESC, id`,
        [SL_LINI]
      ),
      getSlSettings(client),
    ]);
    return NextResponse.json({
      products: products.rows,
      customers: customers.rows,
      kas_bank: kas.rows,
      settings,
    });
  } catch (error: any) {
    console.error("Gagal memuat master Sekar Langit:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
