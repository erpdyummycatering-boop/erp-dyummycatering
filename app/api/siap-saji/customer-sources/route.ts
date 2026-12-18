import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { ensureCustomerSourcesSchema } from "@/lib/siap-saji/customer-sources";

export async function GET(req: NextRequest) {
  const { searchParams } = new URL(req.url);
  const activeOnly = searchParams.get("active_only") === "true";

  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    const whereSql = activeOnly ? "WHERE is_active = TRUE" : "";
    const res = await client.query(
      `SELECT * FROM siap_saji_customer_sources ${whereSql} ORDER BY urutan ASC, id ASC`
    );
    return NextResponse.json(res.rows);
  } catch (error: any) {
    console.error("Gagal mengambil sumber customer siap saji:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, is_active, urutan } = body;

  if (!name || !String(name).trim()) {
    return NextResponse.json({ error: "Nama sumber customer wajib diisi." }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    const res = await client.query(
      `INSERT INTO siap_saji_customer_sources (name, is_active, urutan)
       VALUES ($1, $2, $3)
       RETURNING *`,
      [
        String(name).trim(),
        is_active !== undefined ? Boolean(is_active) : true,
        urutan !== undefined && urutan !== "" ? Number(urutan) : 99,
      ]
    );
    return NextResponse.json(res.rows[0], { status: 201 });
  } catch (error: any) {
    if (error.code === "23505") {
      return NextResponse.json({ error: "Nama sumber customer sudah ada." }, { status: 409 });
    }
    console.error("Gagal membuat sumber customer:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
