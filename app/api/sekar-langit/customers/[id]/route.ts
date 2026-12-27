import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";
import { normalizePhoneNumber } from "@/lib/phoneUtils";

export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    const res = await client.query(`SELECT * FROM customers WHERE id = $1 AND lini = $2`, [Number(id), SL_LINI]);
    if (!res.rows[0]) return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
    return NextResponse.json(res.rows[0]);
  } finally {
    client.release();
  }
}

export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const body = await req.json();
  const phone = normalizePhoneNumber(body.phone);
  const client = await pool.connect();
  try {
    const current = await client.query(`SELECT id FROM customers WHERE id = $1 AND lini = $2`, [Number(id), SL_LINI]);
    if (!current.rows[0]) return NextResponse.json({ error: "Pelanggan tidak ditemukan." }, { status: 404 });
    if (phone) {
      const dup = await client.query(
        `SELECT id FROM customers WHERE lini = $1 AND phone = $2 AND id <> $3 LIMIT 1`,
        [SL_LINI, phone, Number(id)]
      );
      if (dup.rows[0]) return NextResponse.json({ error: "Nomor telepon sudah dipakai pelanggan lain di Sekar Langit." }, { status: 400 });
    }
    const upd = await client.query(
      `UPDATE customers
       SET name = $1, phone = $2, type = $3, address = $4, notes = $5, updated_at = NOW()
       WHERE id = $6 AND lini = $7
       RETURNING *`,
      [String(body.name || "").trim(), phone || null, body.type || "Personal", body.address || null, body.notes || null, Number(id), SL_LINI]
    );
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
    const used = await client.query(
      `SELECT id FROM orders WHERE customer_id = $1 AND lini = $2 LIMIT 1`,
      [Number(id), SL_LINI]
    );
    if (used.rows[0]) {
      return NextResponse.json({ error: "Pelanggan masih memiliki order dan tidak dapat dihapus." }, { status: 400 });
    }
    await client.query(`DELETE FROM customers WHERE id = $1 AND lini = $2`, [Number(id), SL_LINI]);
    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
