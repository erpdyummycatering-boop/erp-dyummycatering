import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";

async function ensureTable() {
  await pool.query(`
    CREATE TABLE IF NOT EXISTS asset_categories (
      id BIGSERIAL PRIMARY KEY,
      name VARCHAR(100) UNIQUE NOT NULL,
      description TEXT,
      created_at TIMESTAMP DEFAULT NOW()
    );
  `);
  await pool.query(`
    INSERT INTO asset_categories (name)
    SELECT DISTINCT category FROM assets WHERE category IS NOT NULL AND category <> ''
    ON CONFLICT (name) DO NOTHING;
  `);
}

export async function GET() {
  try {
    await ensureTable();
    const res = await pool.query(`
      SELECT
        c.id,
        c.name,
        c.description,
        c.created_at,
        COUNT(a.id)::int AS item_count,
        COALESCE(SUM(a.qty), 0)::int AS total_qty
      FROM asset_categories c
      LEFT JOIN assets a ON a.category = c.name
      GROUP BY c.id, c.name, c.description, c.created_at
      ORDER BY c.name ASC
    `);
    return NextResponse.json({ categories: res.rows });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal mengambil daftar kategori" },
      { status: 500 }
    );
  }
}

export async function POST(request: NextRequest) {
  try {
    await ensureTable();
    const { name, description } = await request.json();
    if (!name?.trim()) {
      return NextResponse.json({ error: "Nama kategori wajib diisi" }, { status: 400 });
    }
    const res = await pool.query(
      `INSERT INTO asset_categories (name, description) VALUES ($1, $2) RETURNING *`,
      [name.trim(), description?.trim() || null]
    );
    return NextResponse.json({ category: res.rows[0] }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal menambahkan kategori" },
      { status: 500 }
    );
  }
}

export async function PUT(request: NextRequest) {
  const client = await pool.connect();
  try {
    const { id, name, description } = await request.json();
    if (!id || !name?.trim()) {
      return NextResponse.json({ error: "ID dan nama kategori wajib diisi" }, { status: 400 });
    }
    await client.query("BEGIN");
    const oldRes = await client.query(`SELECT name FROM asset_categories WHERE id = $1`, [id]);
    if (oldRes.rowCount === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Kategori tidak ditemukan" }, { status: 404 });
    }
    const oldName = oldRes.rows[0].name;
    const newName = name.trim();

    const upd = await client.query(
      `UPDATE asset_categories SET name = $1, description = $2 WHERE id = $3 RETURNING *`,
      [newName, description?.trim() || null, id]
    );
    if (oldName !== newName) {
      await client.query(`UPDATE assets SET category = $1, updated_at = NOW() WHERE category = $2`, [
        newName,
        oldName,
      ]);
    }
    await client.query("COMMIT");
    return NextResponse.json({ category: upd.rows[0] });
  } catch (error: any) {
    await client.query("ROLLBACK");
    return NextResponse.json(
      { error: error.message || "Gagal memperbarui kategori" },
      { status: 500 }
    );
  } finally {
    client.release();
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const id = searchParams.get("id");
    if (!id) {
      return NextResponse.json({ error: "ID kategori wajib diisi" }, { status: 400 });
    }
    const catRes = await pool.query(`SELECT name FROM asset_categories WHERE id = $1`, [id]);
    if (catRes.rowCount === 0) {
      return NextResponse.json({ error: "Kategori tidak ditemukan" }, { status: 404 });
    }
    const catName = catRes.rows[0].name;
    const usedRes = await pool.query(`SELECT COUNT(*)::int AS cnt FROM assets WHERE category = $1`, [
      catName,
    ]);
    if (usedRes.rows[0].cnt > 0) {
      return NextResponse.json(
        { error: `Kategori "${catName}" masih digunakan oleh ${usedRes.rows[0].cnt} aset.` },
        { status: 400 }
      );
    }
    await pool.query(`DELETE FROM asset_categories WHERE id = $1`, [id]);
    return NextResponse.json({ deleted: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || "Gagal menghapus kategori" },
      { status: 500 }
    );
  }
}
