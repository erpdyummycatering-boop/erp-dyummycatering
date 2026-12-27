import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    const orderRes = await client.query(
      `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address,
              GREATEST(o.grand_total - COALESCE(o.paid_amount, 0), 0) AS sisa_tagihan
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       WHERE o.id = $1 AND o.lini = $2`,
      [Number(id), SL_LINI]
    );
    if (!orderRes.rows[0]) return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
    const items = await client.query(
      `SELECT oi.*, p.name AS product_name, p.sku
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = $1
       ORDER BY oi.id`,
      [Number(id)]
    );
    const payments = await client.query(
      `SELECT op.*, kb.nama_rekening, kb.nama_bank, kb.no_rekening
       FROM order_payments op
       LEFT JOIN kas_bank kb ON op.kas_bank_id = kb.id
       WHERE op.order_id = $1 AND op.cancelled_at IS NULL
       ORDER BY op.payment_date, op.id`,
      [Number(id)]
    );
    return NextResponse.json({ ...orderRes.rows[0], items: items.rows, payments: payments.rows });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const existing = await client.query(
      `SELECT * FROM orders WHERE id = $1 AND lini = $2 FOR UPDATE`,
      [Number(id), SL_LINI]
    );
    if (!existing.rows[0]) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
    }
    if (existing.rows[0].status_order === "Dibatalkan") {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Order yang dibatalkan tidak dapat diubah." }, { status: 400 });
    }

    const items = Array.isArray(body.items) ? body.items : null;
    let itemsSubtotal = 0;
    if (items) {
      await client.query(`DELETE FROM order_items WHERE order_id = $1`, [Number(id)]);
      for (const it of items) {
        const qty = Number(it.quantity || 0);
        const price = Number(it.price || 0);
        const subtotal = qty * price;
        itemsSubtotal += subtotal;
        await client.query(
          `INSERT INTO order_items (order_id, product_id, custom_menu, notes, price, quantity, discount, subtotal)
           VALUES ($1, $2, $3, $4, $5, $6, 0, $7)`,
          [Number(id), Number(it.product_id), it.custom_menu || null, it.notes || null, price, qty, subtotal]
        );
      }
    } else {
      const sumRes = await client.query(
        `SELECT COALESCE(SUM(subtotal),0) AS total FROM order_items WHERE order_id = $1`,
        [Number(id)]
      );
      itemsSubtotal = Number(sumRes.rows[0].total);
    }

    const shippingFee = body.shipping_fee !== undefined ? Number(body.shipping_fee) : Number(existing.rows[0].shipping_fee || 0);
    const discount = body.discount !== undefined ? Number(body.discount) : Number(existing.rows[0].discount || 0);
    const grandTotal = Math.max(0, itemsSubtotal + shippingFee - discount);
    const paid = Number(existing.rows[0].paid_amount || 0);
    const status = paid <= 0 ? "Belum Lunas" : paid + 0.009 >= grandTotal ? "Lunas" : "DP";

    const upd = await client.query(
      `UPDATE orders SET
         order_date = COALESCE($1, order_date),
         delivery_date = COALESCE($2, delivery_date),
         due_date = $3,
         venue = COALESCE($4, venue),
         order_notes = COALESCE($5, order_notes),
         shipping_fee = $6,
         discount = $7,
         grand_total = $8,
         status_payment = $9,
         updated_at = NOW()
       WHERE id = $10 AND lini = $11
       RETURNING *`,
      [
        body.order_date || null,
        body.delivery_date || null,
        body.due_date || existing.rows[0].due_date,
        body.venue || null,
        body.order_notes || null,
        shippingFee,
        discount,
        grandTotal,
        status,
        Number(id),
        SL_LINI,
      ]
    );
    await client.query("COMMIT");
    return NextResponse.json(upd.rows[0]);
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json().catch(() => ({}));
  const client = await pool.connect();
  try {
    const upd = await client.query(
      `UPDATE orders
       SET status_order = 'Dibatalkan', cancel_reason = $1, cancelled_at = NOW(), updated_at = NOW()
       WHERE id = $2 AND lini = $3
       RETURNING *`,
      [body.reason || "Dibatalkan", Number(id), SL_LINI]
    );
    if (!upd.rows[0]) return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
    return NextResponse.json(upd.rows[0]);
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
