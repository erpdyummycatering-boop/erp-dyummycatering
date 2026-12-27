import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";
import { normalizePhoneNumber } from "@/lib/phoneUtils";

export async function GET(req: NextRequest) {
  const { searchParams: p } = new URL(req.url);
  const page = Math.max(1, Number(p.get("page") || 1));
  const limit = Math.min(1000, Number(p.get("limit") || 20));
  const offset = (page - 1) * limit;
  const search = p.get("search") || "";
  const dropdown = p.get("dropdown") === "true";

  const wheres = ["c.lini = $1"];
  const vals: any[] = [SL_LINI];
  let idx = 2;
  if (search) {
    wheres.push(`(c.name ILIKE $${idx} OR c.phone ILIKE $${idx} OR c.address ILIKE $${idx})`);
    vals.push(`%${search}%`);
    idx++;
  }
  const whereSql = "WHERE " + wheres.join(" AND ");
  const client = await pool.connect();
  try {
    const countRes = await client.query(`SELECT COUNT(*) FROM customers c ${whereSql}`, vals);
    const dataRes = await client.query(
      `SELECT c.*,
              (SELECT COUNT(*) FROM orders o WHERE o.customer_id = c.id AND o.lini = $1 AND o.status_order <> 'Dibatalkan') AS total_orders,
              (SELECT COALESCE(SUM(o.grand_total),0) FROM orders o WHERE o.customer_id = c.id AND o.lini = $1 AND o.status_order <> 'Dibatalkan') AS total_omset
       FROM customers c
       ${whereSql}
       ORDER BY c.id DESC
       LIMIT $${idx} OFFSET $${idx + 1}`,
      [...vals, dropdown ? 1000 : limit, dropdown ? 0 : offset]
    );
    const total = Number(countRes.rows[0].count);
    return NextResponse.json({
      data: dataRes.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit) || 1,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name || "").trim();
  const phone = normalizePhoneNumber(body.phone);
  if (!name || !phone) {
    return NextResponse.json({ error: "Nama dan nomor telepon wajib diisi." }, { status: 400 });
  }
  const client = await pool.connect();
  try {
    const exist = await client.query(
      `SELECT id, name FROM customers
       WHERE lini = $1 AND (
         phone = $2 OR regexp_replace(COALESCE(phone,''), '\\D', '', 'g') = $3
       ) LIMIT 1`,
      [SL_LINI, phone, phone]
    );
    if (exist.rows.length > 0) {
      return NextResponse.json({ error: `Nomor ini sudah terdaftar atas nama "${exist.rows[0].name}".` }, { status: 400 });
    }
    const ins = await client.query(
      `INSERT INTO customers (name, phone, type, address, notes, lini, status)
       VALUES ($1, $2, $3, $4, $5, $6, 'Aktif') RETURNING *`,
      [name, phone, body.type || "Personal", body.address || null, body.notes || null, SL_LINI]
    );
    return NextResponse.json(ins.rows[0], { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
