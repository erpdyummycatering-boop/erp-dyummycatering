import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import pool from "@/lib/db";
import { normalizePhoneNumber } from "@/lib/phoneUtils";
import { enqueueCateringCreate, phoneMatchSql } from "@/lib/integration/orderHooks";
import { publishJobsAfterResponse } from "@/lib/qstash";

export async function GET(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userRole = (session?.user as any)?.role;
  const userId = (session?.user as any)?.id;

  const { searchParams: p } = new URL(req.url);
  const page = Math.max(1, Number(p.get("page") || 1));
  const limit = Math.min(100, Number(p.get("limit") || 20));
  const offset = (page - 1) * limit;
  const search = p.get("search") || "";
  const status_order = p.get("status_order") || "";
  const status_payment = p.get("status_payment") || "";
  const date_from = p.get("date_from") || "";
  const date_to = p.get("date_to") || "";
  const pic_id = p.get("pic_id") || "";
  const sort_by = p.get("sort_by") || "closing_date";
  const sort_dir = (p.get("sort_dir") || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";

  const wheres: string[] = ["o.lini = 'catering'"];
  const vals: any[] = [];
  let idx = 1;

  if (search) { wheres.push(`(c.name ILIKE $${idx} OR o.venue ILIKE $${idx})`); vals.push(`%${search}%`); idx++; }
  if (status_order) { wheres.push(`o.status_order = $${idx}`); vals.push(status_order); idx++; }
  if (status_payment) { wheres.push(`o.status_payment = $${idx}`); vals.push(status_payment); idx++; }
  
  if (userRole === "CS / Sales") {
    wheres.push(`o.pic_id = $${idx}`);
    vals.push(userId);
    idx++;
  } else if (pic_id) {
    wheres.push(`o.pic_id = $${idx}`);
    vals.push(pic_id);
    idx++;
  }
  
  if (date_from) { wheres.push(`o.delivery_date >= $${idx}`); vals.push(date_from); idx++; }
  if (date_to) { wheres.push(`o.delivery_date <= $${idx}`); vals.push(date_to); idx++; }

  const where = wheres.length ? "WHERE " + wheres.join(" AND ") : "";

  let orderBySql = `ORDER BY COALESCE(o.closing_date, o.order_date) ${sort_dir}, o.id ${sort_dir}`;
  if (sort_by === "closing_date" || sort_by === "order_date") {
    orderBySql = `ORDER BY COALESCE(o.closing_date, o.order_date) ${sort_dir}, o.id ${sort_dir}`;
  } else if (sort_by === "delivery_date") {
    orderBySql = `ORDER BY o.delivery_date ${sort_dir}, o.id ${sort_dir}`;
  }

  const client = await pool.connect();
  try {
    const [countRes, dataRes] = await Promise.all([
      client.query(`SELECT COUNT(*) FROM orders o JOIN customers c ON o.customer_id=c.id ${where}`, vals),
      client.query(`
        SELECT o.*,c.name AS customer_name,u.name AS pic_name,
          (SELECT json_agg(json_build_object(
            'id',oi.id,'product_id',oi.product_id,'product_name',pr.name,
            'price',oi.price,'quantity',oi.quantity,'discount',oi.discount,'subtotal',oi.subtotal,
            'custom_menu',oi.custom_menu
          )) FROM order_items oi LEFT JOIN products pr ON oi.product_id=pr.id WHERE oi.order_id=o.id) AS items
        FROM orders o JOIN customers c ON o.customer_id=c.id LEFT JOIN users u ON o.pic_id=u.id
        ${where} ${orderBySql} LIMIT $${idx} OFFSET $${idx+1}`,
        [...vals, limit, offset])
    ]);
    const total = Number(countRes.rows[0].count);
    return NextResponse.json({ data: dataRes.rows, total, page, limit, totalPages: Math.ceil(total / limit) });
  } finally { client.release(); }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userRole = (session?.user as any)?.role;
  const userId = (session?.user as any)?.id;
  const createdBy = session?.user
    ? `${session.user.name || ""} | ${(session.user as { name?: string; role?: string }).role || ""}`.trim()
    : null;

  const body = await req.json();
  const {
    customer_id, customer_name, customer_phone, recipient_name, recipient_phone, pic_id,
    order_date, delivery_date, departure_time, arrival_time, shipping_fee, additional_menu_price,
    venue, order_notes, status_payment, items,
  } = body;
  const idempotencyKey = String(body.idempotency_key || "").trim().slice(0, 80);
  if (!customer_id || !delivery_date) return NextResponse.json({ error: "customer_id dan delivery_date wajib" }, { status: 400 });

  const client = await pool.connect();
  try {
    await client.query("BEGIN");
    const phoneNorm = normalizePhoneNumber(customer_phone);
    const grandTotal = (items || []).reduce((s: number, i: any) => s + (i.price * i.quantity - (i.discount || 0)), 0) + Number(shipping_fee || 0) + Number(additional_menu_price || 0);
    const lockKey = idempotencyKey || [String(customer_id), phoneNorm, String(customer_name || ""), String(delivery_date).slice(0, 10), String(grandTotal)].join("|");
    await client.query("SELECT pg_advisory_xact_lock(hashtext($1)::bigint)", [lockKey]);

    let final_pic_id = pic_id;
    if (userRole === "CS / Sales") {
      final_pic_id = userId;
    }

    let final_customer_id = customer_id;
    if (final_customer_id === "new") {
      if (!customer_name) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Nama customer baru wajib diisi" }, { status: 400 });
      }
      const exist = phoneNorm
        ? await client.query(`SELECT id FROM customers WHERE ${phoneMatchSql("phone")} = $1 AND (lini = 'catering' OR lini IS NULL) LIMIT 1`, [phoneNorm])
        : { rows: [] as { id: number }[] };
      if (exist.rows.length > 0) {
        final_customer_id = exist.rows[0].id;
      } else {
        const ins = await client.query(
          "INSERT INTO customers (name, phone, type, notes, created_by, lini) VALUES ($1, $2, $3, $4, $5, 'catering') RETURNING id",
          [customer_name, phoneNorm || null, "Perorangan", order_notes || null, createdBy]
        );
        final_customer_id = ins.rows[0].id;

        // Auto-create lead since it's the contact's first entry
        await client.query(
          `INSERT INTO leads (customer_id, pic_id, lead_date, source, status, notes) VALUES ($1, $2, $3, $4, $5, $6)`,
          [
            final_customer_id,
            final_pic_id || null,
            order_date || new Date().toISOString().split("T")[0],
            "WhatsApp",
            "Prospek",
            order_notes || null
          ]
        );
      }
    }

    // Check if repeat customer (if customer has any previous orders in database)
    const prevOrderRes = await client.query(
      `SELECT COUNT(*) FROM orders WHERE customer_id = $1`,
      [final_customer_id]
    );
    let jenis_order = "New Order";
    if (Number(prevOrderRes.rows[0].count) > 0) {
      jenis_order = "Repeat Order";
    } else {
      // Also check by phone if phone exists
      const customerRes = await client.query("SELECT phone FROM customers WHERE id = $1", [final_customer_id]);
      const phone = normalizePhoneNumber(customerRes.rows[0]?.phone);
      if (phone) {
        const phoneOrdersRes = await client.query(
          `SELECT COUNT(*) FROM orders o JOIN customers c ON o.customer_id = c.id WHERE ${phoneMatchSql("c.phone")} = $1 AND (c.lini = 'catering' OR c.lini IS NULL)`,
          [phone]
        );
        if (Number(phoneOrdersRes.rows[0].count) > 0) {
          jenis_order = "Repeat Order";
        }
      }
    }

    const final_order_date = order_date || new Date().toISOString().split("T")[0];

    const duplicate = await client.query(
      `SELECT * FROM orders
       WHERE lini = 'catering' AND customer_id = $1 AND delivery_date = $2::date
         AND grand_total = $3::numeric
         AND created_at >= now() - interval '20 seconds'
       ORDER BY id DESC LIMIT 1`,
      [final_customer_id, String(delivery_date).slice(0, 10), grandTotal]
    );
    if (duplicate.rows[0]) {
      await client.query("COMMIT");
      return NextResponse.json({ ...duplicate.rows[0], duplicate: true }, { status: 200 });
    }

    const orderRes = await client.query(
      `INSERT INTO orders (
        customer_id, recipient_name, recipient_phone, pic_id, order_date, delivery_date, 
        departure_time, arrival_time, shipping_fee, additional_menu_price, venue, order_notes, 
        status_payment, grand_total, status_order, jenis_order, closing_date
      )
      VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, $14, $15, $16, $17) 
      RETURNING *`,
      [
        final_customer_id,
        recipient_name || null,
        recipient_phone || null,
        final_pic_id || null,
        final_order_date,
        delivery_date,
        departure_time || null,
        arrival_time || null,
        Number(shipping_fee || 0),
        Number(additional_menu_price || 0),
        venue,
        order_notes,
        status_payment || "Belum Lunas",
        grandTotal,
        "Baru",
        jenis_order,
        final_order_date
      ]
    );
    const orderId = orderRes.rows[0].id;
    for (const item of (items || [])) {
      const subtotal = item.price * item.quantity - (item.discount || 0);
      await client.query(
        `INSERT INTO order_items (order_id,product_id,price,quantity,discount,subtotal,custom_menu,notes) VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [orderId, item.product_id, item.price, item.quantity, item.discount || 0, subtotal, item.custom_menu || null, item.notes || null]
      );
    }
    
    // Auto-update last active lead to 'Closing'
    await client.query(
      `UPDATE leads 
       SET status = 'Closing' 
       WHERE customer_id = $1 AND status NOT IN ('Closing', 'Reject')`,
      [final_customer_id]
    );

    const kledoJobIds = await enqueueCateringCreate(client, {
      orderId: Number(orderId),
      userId: userId ? Number(userId) : null,
      deliveryDate: String(delivery_date).slice(0, 10),
      lini: "catering",
      inputSource: "manual",
    });

    await client.query("COMMIT");
    publishJobsAfterResponse(kledoJobIds);
    return NextResponse.json(orderRes.rows[0], { status: 201 });
  } catch (e: any) {
    await client.query("ROLLBACK");
    console.error("Gagal menyimpan order:", e);
    return NextResponse.json({ error: e.message }, { status: 500 });
  } finally { client.release(); }
}
