import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const assetRes = await pool.query(`SELECT * FROM assets WHERE id = $1`, [id]);

    if (assetRes.rowCount === 0) {
      return NextResponse.json({ error: "Aset tidak ditemukan" }, { status: 404 });
    }

    const historyRes = await pool.query(
      `SELECT oi.*, o.opname_code, o.title, o.opname_date, o.conducted_by
       FROM asset_stock_opname_items oi
       JOIN asset_stock_opnames o ON o.id = oi.opname_id
       WHERE oi.asset_id = $1
       ORDER BY o.opname_date DESC, oi.created_at DESC
       LIMIT 20`,
      [id]
    );

    return NextResponse.json({
      asset: assetRes.rows[0],
      opname_history: historyRes.rows,
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal mengambil detail aset" },
      { status: 500 }
    );
  }
}

export async function PUT(
  request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const body = await request.json();
    const { name, category, location, qty, unit, condition, inventory_no, notes } = body;

    const result = await pool.query(
      `UPDATE assets
       SET name = COALESCE($1, name),
           category = COALESCE($2, category),
           location = $3,
           qty = COALESCE($4, qty),
           unit = COALESCE($5, unit),
           condition = COALESCE($6, condition),
           inventory_no = $7,
           notes = $8,
           updated_at = NOW()
       WHERE id = $9
       RETURNING *`,
      [
        name?.trim() || null,
        category?.trim() || null,
        location?.trim() || null,
        qty !== undefined ? Number(qty) : null,
        unit?.trim() || null,
        condition?.trim() || null,
        inventory_no?.trim() || null,
        notes?.trim() || null,
        id,
      ]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Aset tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json({ asset: result.rows[0] });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal memperbarui aset" },
      { status: 500 }
    );
  }
}

export async function DELETE(
  _request: NextRequest,
  context: { params: Promise<{ id: string }> }
) {
  try {
    const { id } = await context.params;
    const result = await pool.query(
      `DELETE FROM assets WHERE id = $1 RETURNING id`,
      [id]
    );

    if (result.rowCount === 0) {
      return NextResponse.json({ error: "Aset tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json({ deleted: true, id });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal menghapus aset" },
      { status: 500 }
    );
  }
}
