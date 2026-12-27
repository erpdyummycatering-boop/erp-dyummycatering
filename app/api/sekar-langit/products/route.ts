import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";

export async function GET(req: NextRequest) {
  const { searchParams: p } = new URL(req.url);
  const page = Math.max(1, Number(p.get("page") || 1));
  const limit = Math.min(200, Number(p.get("limit") || 50));
  const offset = (page - 1) * limit;
  const search = p.get("search") || "";
  const client = await pool.connect();
  try {
    const wheres = ["p.lini = $1"];
    const vals: any[] = [SL_LINI];
    if (search) {
      wheres.push(`(p.name ILIKE $2 OR p.sku ILIKE $2)`);
      vals.push(`%${search}%`);
    }
    const whereSql = "WHERE " + wheres.join(" AND ");
    const countRes = await client.query(`SELECT COUNT(*) FROM products p ${whereSql}`, vals);
    const dataRes = await client.query(
      `SELECT p.*, pc.name AS category_name
       FROM products p
       LEFT JOIN product_categories pc ON p.category_id = pc.id
       ${whereSql}
       ORDER BY p.sku ASC
       LIMIT $${vals.length + 1} OFFSET $${vals.length + 2}`,
      [...vals, limit, offset]
    );
    const cats = await client.query(
      `SELECT * FROM product_categories WHERE lini = $1 ORDER BY name`,
      [SL_LINI]
    );
    return NextResponse.json({
      data: dataRes.rows,
      total: Number(countRes.rows[0].count),
      page,
      limit,
      categories: cats.rows,
    });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const sku = String(body.sku || "").trim();
  const name = String(body.name || "").trim();
  if (!sku || !name || body.price === undefined) {
    return NextResponse.json({ error: "SKU, nama, dan harga wajib diisi." }, { status: 400 });
  }
  const client = await pool.connect();
  try {
    const exist = await client.query(`SELECT id FROM products WHERE sku = $1`, [sku]);
    if (exist.rows[0]) return NextResponse.json({ error: `SKU '${sku}' sudah digunakan.` }, { status: 400 });
    const ins = await client.query(
      `INSERT INTO products (sku, name, category_id, description, price, lini, status, is_half_portion)
       VALUES ($1, $2, $3, $4, $5, $6, 'Aktif', false) RETURNING *`,
      [sku, name, body.category_id ? Number(body.category_id) : null, body.description || null, Number(body.price), SL_LINI]
    );
    return NextResponse.json(ins.rows[0], { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
