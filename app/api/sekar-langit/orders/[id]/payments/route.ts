import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import pool from "@/lib/db";
import { SL_LINI, isSlAccountingMode } from "@/lib/sekar-langit/constants";
import { postSubsequentPayment } from "@/lib/sekar-langit/accounting";

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const session = await getServerSession(authOptions);
  const body = await req.json();
  const amount = Number(body.amount || 0);
  const kasBankId = Number(body.kas_bank_id || 0);
  if (amount <= 0 || !kasBankId) {
    return NextResponse.json({ error: "Nominal dan rekening kas/bank wajib diisi." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const orderRes = await client.query(
      `SELECT * FROM orders WHERE id = $1 AND lini = $2 FOR UPDATE`,
      [Number(id), SL_LINI]
    );
    const order = orderRes.rows[0];
    if (!order) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
    }
    const paidBefore = Number(order.paid_amount || 0);
    const grandTotal = Number(order.grand_total || 0);
    if (paidBefore + amount - grandTotal > 0.009) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Nominal melebihi sisa tagihan." }, { status: 400 });
    }

    const itemsRes = await client.query(
      `SELECT COALESCE(SUM(subtotal),0) AS total FROM order_items WHERE order_id = $1`,
      [Number(id)]
    );
    const mode = isSlAccountingMode(order.dp_accounting_mode) ? order.dp_accounting_mode : "accrual";
    const posted = await postSubsequentPayment(client, {
      orderId: Number(id),
      invoiceNo: order.invoice_no || order.no_struk,
      paymentDate: body.payment_date || new Date().toISOString().slice(0, 10),
      amount,
      kasBankId,
      mode,
      paidBefore,
      grandTotal,
      itemsSubtotal: Number(itemsRes.rows[0].total),
      shippingFee: Number(order.shipping_fee || 0),
      discount: Number(order.discount || 0),
    });

    const payRes = await client.query(
      `INSERT INTO order_payments (order_id, lini, payment_date, amount, kas_bank_id, journal_id, notes, created_by)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING *`,
      [
        Number(id),
        SL_LINI,
        body.payment_date || new Date().toISOString().slice(0, 10),
        amount,
        kasBankId,
        posted.journalId,
        body.notes || null,
        session?.user?.name || null,
      ]
    );

    await client.query(
      `UPDATE orders SET paid_amount = $1, status_payment = $2, updated_at = NOW() WHERE id = $3`,
      [posted.paidAfter, posted.status, Number(id)]
    );
    await client.query("COMMIT");
    return NextResponse.json(payRes.rows[0], { status: 201 });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
