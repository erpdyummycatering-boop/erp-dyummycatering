import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { ensureCustomerSourcesSchema } from "@/lib/siap-saji/customer-sources";

export async function PUT(req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const body = await req.json();
  const { name, is_active, urutan } = body;

  if (!name || !String(name).trim()) {
    return NextResponse.json({ error: "Nama sumber customer wajib diisi." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    const res = await client.query(
      `UPDATE siap_saji_customer_sources
       SET name = $1,
           is_active = $2,
           urutan = $3,
           updated_at = CURRENT_TIMESTAMP
       WHERE id = $4
       RETURNING *`,
      [
        String(name).trim(),
        is_active !== undefined ? Boolean(is_active) : true,
        urutan !== undefined && urutan !== "" ? Number(urutan) : 99,
        id,
      ]
    );
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Sumber customer tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json(res.rows[0]);
  } catch (error: any) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Nama sumber customer sudah ada." }, { status: 409 });
    }
    console.error("Gagal memperbarui sumber customer:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function DELETE(_req: NextRequest, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    const res = await client.query(
      `DELETE FROM siap_saji_customer_sources WHERE id = $1 RETURNING id`,
      [id]
    );
    if (res.rows.length === 0) {
      return NextResponse.json({ error: "Sumber customer tidak ditemukan." }, { status: 404 });
    }
    return NextResponse.json({ deleted: true, id: Number(id) });
  } catch (error: any) {
    console.error("Gagal menghapus sumber customer:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
