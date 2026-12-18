import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET() {
  try {
    const res = await pool.query(
      `SELECT * FROM asset_stock_opnames
       ORDER BY opname_date DESC, created_at DESC
       LIMIT 50`
    );
    return NextResponse.json({ opnames: res.rows });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal mengambil riwayat stock opname" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  const client = await pool.connect();
  try {
    const body = await request.json();
    const { title, opname_date, conducted_by, notes, items } = body;

    if (!title || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json(
        { error: "Judul opname dan minimal 1 item wajib diisi" },
        { status: 400 }
      );
    }

    await client.query("BEGIN");

    const opnameCode = `OPN-${new Date().toISOString().slice(0, 10).replace(/-/g, "")}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

    let totalDiff = 0;
    for (const item of items) {
      const sysQty = Number(item.system_qty) || 0;
      const physQty = Number(item.physical_qty) || 0;
      totalDiff += Math.abs(physQty - sysQty);
    }

    const opnameRes = await client.query(
      `INSERT INTO asset_stock_opnames (
        opname_code, title, opname_date, conducted_by, notes, status, total_items, total_diff
      ) VALUES ($1, $2, COALESCE($3::date, CURRENT_DATE), $4, $5, 'completed', $6, $7)
      RETURNING *`,
      [
        opnameCode,
        title.trim(),
        opname_date || null,
        conducted_by?.trim() || "Admin",
        notes?.trim() || null,
        items.length,
        totalDiff,
      ]
    );

    const opname = opnameRes.rows[0];

    for (const item of items) {
      const sysQty = Number(item.system_qty) || 0;
      const physQty = Number(item.physical_qty) || 0;
      const diff = physQty - sysQty;
      const physCond = (item.physical_condition || "Baik").trim();

      await client.query(
        `INSERT INTO asset_stock_opname_items (
          opname_id, asset_id, system_qty, physical_qty, qty_diff, previous_condition, physical_condition, notes
        ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [
          opname.id,
          item.asset_id,
          sysQty,
          physQty,
          diff,
          item.previous_condition || null,
          physCond,
          item.notes?.trim() || null,
        ]
      );

      // Directly update master asset qty & condition
      await client.query(
        `UPDATE assets
         SET qty = $1,
             condition = $2,
             last_opname_at = NOW(),
             updated_at = NOW()
         WHERE id = $3`,
        [physQty, physCond, item.asset_id]
      );
    }

    await client.query("COMMIT");

    return NextResponse.json({ opname }, { status: 201 });
  } catch (error: any) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: error.message || "Gagal menyimpan stock opname" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}
