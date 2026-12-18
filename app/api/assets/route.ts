import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const category = searchParams.get("category") || "";
    const condition = searchParams.get("condition") || "";
    const search = searchParams.get("search") || "";

    const conditions: string[] = [];
    const params: any[] = [];
    let idx = 1;

    if (category && category !== "ALL") {
      conditions.push(`category = $${idx++}`);
      params.push(category);
    }
    if (condition && condition !== "ALL") {
      conditions.push(`condition = $${idx++}`);
      params.push(condition);
    }
    if (search) {
      conditions.push(
        `(name ILIKE $${idx} OR asset_code ILIKE $${idx} OR COALESCE(inventory_no, '') ILIKE $${idx} OR COALESCE(location, '') ILIKE $${idx})`
      );
      params.push(`%${search}%`);
      idx++;
    }

    const whereClause = conditions.length > 0 ? `WHERE ${conditions.join(" AND ")}` : "";

    const [assetsRes, categoriesRes, summaryRes] = await Promise.all([
      pool.query(
        `SELECT * FROM assets ${whereClause} ORDER BY category ASC, name ASC`,
        params
      ),
      pool.query(
        `SELECT category, COUNT(*)::int AS item_count, COALESCE(SUM(qty), 0)::int AS total_qty
         FROM assets
         GROUP BY category
         ORDER BY category ASC`
      ),
      pool.query(
        `SELECT
           COUNT(*)::int AS total_items,
           COALESCE(SUM(qty), 0)::int AS total_qty,
           COUNT(*) FILTER (WHERE condition ILIKE 'Baik%')::int AS baik_count,
           COUNT(*) FILTER (WHERE condition NOT ILIKE 'Baik%')::int AS non_baik_count
         FROM assets`
      ),
    ]);

    return NextResponse.json({
      assets: assetsRes.rows,
      categories: categoriesRes.rows,
      summary: summaryRes.rows[0] || {
        total_items: 0,
        total_qty: 0,
        baik_count: 0,
        non_baik_count: 0,
      },
    });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal mengambil data aset" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const {
      asset_code,
      name,
      category,
      location,
      qty = 0,
      unit = "pcs",
      condition = "Baik",
      inventory_no = null,
      notes = null,
      metadata = {},
    } = body;

    if (!name || !category) {
      return NextResponse.json(
        { error: "Nama aset dan kategori wajib diisi" },
        { status: 400 }
      );
    }

    const generatedCode =
      asset_code?.trim() ||
      `AST-${Date.now().toString(36).toUpperCase()}`;

    const result = await pool.query(
      `INSERT INTO assets (
        asset_code, name, category, location, qty, unit, condition, inventory_no, source_sheet, metadata, notes
      ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'Manual', $9::jsonb, $10)
      RETURNING *`,
      [
        generatedCode,
        name.trim(),
        category.trim(),
        location?.trim() || null,
        Number(qty) || 0,
        unit.trim() || "pcs",
        condition.trim() || "Baik",
        inventory_no?.trim() || null,
        JSON.stringify(metadata || {}),
        notes?.trim() || null,
      ]
    );

    return NextResponse.json({ asset: result.rows[0] }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal menambahkan aset" },
      { status: 500 }
    );
  }
}
