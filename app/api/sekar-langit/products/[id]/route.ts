import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const client = await pool.connect();
  try {
    const upd = await client.query(
      `UPDATE products
       SET sku = $1, name = $2, category_id = $3, description = $4, price = $5, status = $6, updated_at = NOW()
       WHERE id = $7 AND lini = $8
       RETURNING *`,
      [
        String(body.sku || "").trim(),
        String(body.name || "").trim(),
        body.category_id ? Number(body.category_id) : null,
        body.description || null,
        Number(body.price),
        body.status || "Aktif",
        Number(id),
        SL_LINI,
      ]
    );
    if (!upd.rows[0]) return NextResponse.json({ error: "Produk tidak ditemukan." }, { status: 404 });
    return NextResponse.json(upd.rows[0]);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function DELETE(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    const used = await client.query(`SELECT id FROM order_items WHERE product_id = $1 LIMIT 1`, [Number(id)]);
    if (used.rows[0]) {
      await client.query(`UPDATE products SET status = 'Nonaktif', updated_at = NOW() WHERE id = $1 AND lini = $2`, [Number(id), SL_LINI]);
      return NextResponse.json({ success: true, deactivated: true });
    }
    await client.query(`DELETE FROM products WHERE id = $1 AND lini = $2`, [Number(id), SL_LINI]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
