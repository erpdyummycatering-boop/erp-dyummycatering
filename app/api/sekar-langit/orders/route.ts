import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";
import { nextSlInvoiceNo } from "@/lib/sekar-langit/invoice-no";
import { getSlSettings } from "@/lib/sekar-langit/settings";
import { postInvoiceCreated } from "@/lib/sekar-langit/accounting";
import { normalizePhoneNumber } from "@/lib/phoneUtils";

export async function GET(req: NextRequest) {
  const { searchParams: p } = new URL(req.url);
  const page = Math.max(1, Number(p.get("page") || 1));
  const limit = Math.min(100, Number(p.get("limit") || 20));
  const offset = (page - 1) * limit;
  const search = p.get("search") || "";
  const status_payment = p.get("status_payment") || "";
  const date_from = p.get("date_from") || "";
  const date_to = p.get("date_to") || "";

  const wheres = ["o.lini = $1"];
  const vals: any[] = [SL_LINI];
  let idx = 2;
  if (search) {
    wheres.push(`(c.name ILIKE $${idx} OR o.invoice_no ILIKE $${idx} OR o.no_struk ILIKE $${idx} OR c.phone ILIKE $${idx})`);
    vals.push(`%${search}%`);
    idx++;
  }
  if (status_payment) {
    wheres.push(`o.status_payment = $${idx}`);
    vals.push(status_payment);
    idx++;
  }
  if (date_from) {
    wheres.push(`o.order_date >= $${idx}::date`);
    vals.push(date_from);
    idx++;
  }
  if (date_to) {
    wheres.push(`o.order_date <= $${idx}::date`);
    vals.push(date_to);
    idx++;
  }
  const whereSql = "WHERE " + wheres.join(" AND ");
  const client = await pool.connect();
  try {
    const countRes = await client.query(
      `SELECT COUNT(*) FROM orders o LEFT JOIN customers c ON o.customer_id = c.id ${whereSql}`,
      vals
    );
    const dataRes = await client.query(
      `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address,
              GREATEST(o.grand_total - COALESCE(o.paid_amount, 0), 0) AS sisa_tagihan
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       ${whereSql}
       ORDER BY o.id DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, limit, offset]
    );
    return NextResponse.json({
      data: dataRes.rows,
      total: Number(countRes.rows[0].count),
      page,
      limit,
      totalPages: Math.ceil(Number(countRes.rows[0].count) / limit) || 1,
    });
  } catch (error: any) {
    console.error("Gagal memuat order Sekar Langit:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const body = await req.json();
  const items = Array.isArray(body.items) ? body.items : [];
  if (items.length === 0) {
    return NextResponse.json({ error: "Minimal satu paket harus diisi." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    let customerId = body.customer_id ? Number(body.customer_id) : null;
    if (!customerId || body.customer_id === "new") {
      const name = String(body.customer_name || "").trim();
      const phone = normalizePhoneNumber(body.customer_phone);
      if (!name) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Nama pelanggan wajib diisi." }, { status: 400 });
      }
      if (phone) {
        const exist = await client.query(
          `SELECT id FROM customers WHERE lini = $1 AND phone = $2 LIMIT 1`,
          [SL_LINI, phone]
        );
        if (exist.rows[0]) {
          customerId = Number(exist.rows[0].id);
          await client.query(
            `UPDATE customers SET name = $1, address = COALESCE($2, address), updated_at = NOW()
             WHERE id = $3 AND lini = $4`,
            [name, body.customer_address || null, customerId, SL_LINI]
          );
        }
      }
      if (!customerId) {
        const ins = await client.query(
          `INSERT INTO customers (name, phone, address, type, lini, status)
           VALUES ($1, $2, $3, 'Personal', $4, 'Aktif') RETURNING id`,
          [name, phone || null, body.customer_address || null, SL_LINI]
        );
        customerId = Number(ins.rows[0].id);
      }
    } else {
      const own = await client.query(`SELECT id FROM customers WHERE id = $1 AND lini = $2`, [customerId, SL_LINI]);
      if (!own.rows[0]) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Pelanggan tidak termasuk lini Sekar Langit." }, { status: 400 });
      }
    }

    const invoiceNo = await nextSlInvoiceNo(client);
    const settings = await getSlSettings(client);
    const mode = settings.accountingMode;
    const orderDate = body.order_date || new Date().toISOString().slice(0, 10);
    const deliveryDate = body.delivery_date || orderDate;
    const dueDate = body.due_date || null;
    const shippingFee = Number(body.shipping_fee || 0);
    const discount = Number(body.discount || 0);

    let itemsSubtotal = 0;
    const normalizedItems = items.map((it: any) => {
      const qty = Number(it.quantity || 0);
      const price = Number(it.price || 0);
      const subtotal = qty * price;
      itemsSubtotal += subtotal;
      return {
        product_id: Number(it.product_id),
        quantity: qty,
        price,
        subtotal,
        custom_menu: it.custom_menu || null,
        notes: it.notes || null,
      };
    });
    const grandTotal = Math.max(0, itemsSubtotal + shippingFee - discount);
    const paidAmount = Math.max(0, Number(body.paid_amount || 0));
    const kasBankId = body.kas_bank_id ? Number(body.kas_bank_id) : null;

    const orderRes = await client.query(
      `INSERT INTO orders (
         customer_id, order_date, delivery_date, due_date, venue, order_notes,
         status_order, status_payment, grand_total, shipping_fee, discount,
         paid_amount, invoice_no, no_struk, lini, input_source, dp_accounting_mode
       ) VALUES (
         $1, $2, $3, $4, $5, $6,
         'Aktif', 'Belum Lunas', $7, $8, $9,
         0, $10, $10, $11, 'manual', $12
       ) RETURNING *`,
      [
        customerId,
        orderDate,
        deliveryDate,
        dueDate,
        body.venue || body.customer_address || null,
        body.order_notes || null,
        grandTotal,
        shippingFee,
        discount,
        invoiceNo,
        SL_LINI,
        mode,
      ]
    );
    const order = orderRes.rows[0];

    for (const it of normalizedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, custom_menu, notes, price, quantity, discount, subtotal)
         VALUES ($1, $2, $3, $4, $5, $6, 0, $7)`,
        [order.id, it.product_id, it.custom_menu, it.notes, it.price, it.quantity, it.subtotal]
      );
    }

    const posted = await postInvoiceCreated(client, {
      orderId: Number(order.id),
      invoiceNo,
      invoiceDate: orderDate,
      itemsSubtotal,
      shippingFee,
      discount,
      paidAmount,
      kasBankId,
      mode,
    });

    if (paidAmount > 0) {
      await client.query(
        `INSERT INTO order_payments (order_id, lini, payment_date, amount, kas_bank_id, journal_id, notes, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          order.id,
          SL_LINI,
          body.payment_date || orderDate,
          posted.paid,
          kasBankId,
          posted.firstJournalId,
          body.payment_notes || "Pembayaran awal / DP",
          session?.user?.name || null,
        ]
      );
    }

    await client.query(
      `UPDATE orders
       SET paid_amount = $1, status_payment = $2, journal_id = $3, updated_at = NOW()
       WHERE id = $4`,
      [posted.paid, posted.status, posted.firstJournalId, order.id]
    );

    await client.query("COMMIT");
    return NextResponse.json({ ...order, invoice_no: invoiceNo, paid_amount: posted.paid, status_payment: posted.status }, { status: 201 });
  } catch (error: any) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Gagal membuat order Sekar Langit:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
