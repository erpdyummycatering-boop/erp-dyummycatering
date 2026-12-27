import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";

export async function GET() {
  const client = await pool.connect();
  try {
    const res = await client.query(
      `SELECT * FROM product_categories WHERE lini = $1 ORDER BY name`,
      [SL_LINI]
    );
    return NextResponse.json({ data: res.rows });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const name = String(body.name || "").trim();
  if (!name) return NextResponse.json({ error: "Nama kategori wajib diisi." }, { status: 400 });
  const client = await pool.connect();
  try {
    const exist = await client.query(
      `SELECT id FROM product_categories WHERE lini = $1 AND LOWER(name) = LOWER($2)`,
      [SL_LINI, name]
    );
    if (exist.rows[0]) return NextResponse.json({ error: "Kategori sudah ada." }, { status: 400 });
    const ins = await client.query(
      `INSERT INTO product_categories (name, description, lini, is_active)
       VALUES ($1, $2, $3, true) RETURNING *`,
      [name, body.description || null, SL_LINI]
    );
    return NextResponse.json(ins.rows[0], { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
