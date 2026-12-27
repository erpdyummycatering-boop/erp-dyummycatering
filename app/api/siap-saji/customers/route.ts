import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { ensureCustomerSourcesSchema } from "@/lib/siap-saji/customer-sources";

export async function GET(req: NextRequest) {
  const { searchParams: p } = new URL(req.url);
  const page = Math.max(1, Number(p.get("page") || 1));
  const limit = Math.min(10000, Number(p.get("limit") || 20));
  const offset = (page - 1) * limit;
  const search = p.get("search") || "";
  const segmen = p.get("segmen") || "";

  const wheres: string[] = ["c.lini = 'siap_saji'"];
  const vals: any[] = [];
  let idx = 1;

  if (search) {
    wheres.push(`(c.name ILIKE $${idx} OR c.phone ILIKE $${idx} OR c.patokan ILIKE $${idx} OR a.kecamatan ILIKE $${idx})`);
    vals.push(`%${search}%`);
    idx++;
  }

  if (segmen) {
    wheres.push(`r.segmen = $${idx}`);
    vals.push(segmen);
    idx++;
  }

  const whereSql = wheres.length ? "WHERE " + wheres.join(" AND ") : "";

  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    // Ensure loyalty_settings table exists
    await client.query(`
      CREATE TABLE IF NOT EXISTS loyalty_settings (
        id INT PRIMARY KEY DEFAULT 1,
        min_order NUMERIC(12,2) DEFAULT 100000,
        point_percentage NUMERIC(5,2) DEFAULT 2.0,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
      INSERT INTO loyalty_settings (id, min_order, point_percentage)
      VALUES (1, 100000, 2.0)
      ON CONFLICT (id) DO NOTHING;
    `);

    const settingsRes = await client.query("SELECT min_order, point_percentage FROM loyalty_settings WHERE id = 1");
    const minOrder = Number(settingsRes.rows[0]?.min_order ?? 100000);
    const pointPercentage = Number(settingsRes.rows[0]?.point_percentage ?? 2.0);

    const [countRes, dataRes] = await Promise.all([
      client.query(
        `SELECT COUNT(*) FROM customers c 
         LEFT JOIN areas a ON c.area_id = a.id
         LEFT JOIN rfm_scores r ON r.customer_id = c.id ${whereSql}`,
        vals
      ),
      client.query(
        `SELECT 
          c.*,
          a.kecamatan AS area_kecamatan,
          a.kota AS area_kota,
          a.shipping_zone,
          cs.name AS source_name,
          r.r_score, r.f_score, r.m_score, r.rfm_total, r.segmen, r.channel_favorit,
          COALESCE(r.monetary, (SELECT COALESCE(SUM(grand_total), 0) FROM orders WHERE customer_id = c.id AND status_order <> 'Dibatalkan')) AS total_omset,
          COALESCE(r.frequency, (SELECT COUNT(*) FROM orders WHERE customer_id = c.id AND status_order <> 'Dibatalkan')) AS total_orders,
          r.last_order_date,
          (
            SELECT COALESCE(SUM(
              CASE 
                WHEN o.grand_total >= $${idx + 2} THEN ROUND(o.grand_total * ($${idx + 3} / 100.0))
                ELSE 0 
              END
            ), 0)::numeric
            FROM orders o 
            WHERE o.customer_id = c.id AND o.status_order <> 'Dibatalkan' AND o.lini = 'siap_saji'
          ) AS loyalty_points,
          (
            SELECT COUNT(*) 
            FROM customer_addresses ca 
            WHERE ca.customer_id = c.id
          ) AS total_saved_addresses
        FROM customers c
        LEFT JOIN areas a ON c.area_id = a.id
        LEFT JOIN siap_saji_customer_sources cs ON c.source_id = cs.id
        LEFT JOIN rfm_scores r ON r.customer_id = c.id
        ${whereSql}
        ORDER BY c.id DESC
        LIMIT $${idx} OFFSET $${idx + 1}`,
        [...vals, limit, offset, minOrder, pointPercentage]
      ),
    ]);

    const total = Number(countRes.rows[0].count);
    return NextResponse.json({
      data: dataRes.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      loyalty_settings: {
        min_order: minOrder,
        point_percentage: pointPercentage,
      },
    });
  } catch (error: any) {
    console.error("Gagal mengambil data customer Siap Saji:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const body = await req.json();
  const { name, phone, address, patokan, area_id, type, source_id } = body;

  if (!name || !phone || !area_id || !address || !patokan) {
    return NextResponse.json(
      { error: "Harap lengkapi semua data pelanggan (Nama, No HP, Kecamatan, Alamat Lengkap, dan Patokan/Landmark wajib diisi)." },
      { status: 400 }
    );
  }

  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    const cleanDigits = String(phone).trim().replace(/\D/g, "");
    const normPhone08 = cleanDigits.startsWith("62") ? "0" + cleanDigits.slice(2) : (cleanDigits.startsWith("0") ? cleanDigits : "0" + cleanDigits);
    const altPhone62 = "62" + normPhone08.slice(1);

    const existRes = await client.query(
      `SELECT id, name FROM customers 
       WHERE lini = 'siap_saji'
         AND (phone = $1 OR phone = $2 OR regexp_replace(phone, '\\D', '', 'g') = $3 OR regexp_replace(phone, '\\D', '', 'g') = $4)
       LIMIT 1`,
      [normPhone08, altPhone62, normPhone08, altPhone62]
    );
    if (existRes.rows.length > 0) {
      return NextResponse.json({ error: `Nomor WhatsApp/Telepon ini sudah terdaftar atas nama "${existRes.rows[0].name}".` }, { status: 400 });
    }

    const insRes = await client.query(
      `INSERT INTO customers (name, phone, type, address, patokan, area_id, source_id, lini, status)
       VALUES ($1, $2, $3, $4, $5, $6, $7, 'siap_saji', 'Aktif')
       RETURNING *`,
      [
        name.trim(),
        normPhone08,
        type || "Personal",
        address || null,
        patokan || null,
        area_id ? Number(area_id) : null,
        source_id ? Number(source_id) : null,
      ]
    );

    return NextResponse.json(insRes.rows[0], { status: 201 });
  } catch (error: any) {
    console.error("Gagal menyimpan customer Siap Saji:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
