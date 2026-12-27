import { NextRequest, NextResponse } from "next/server";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";

export async function GET(req: NextRequest) {
  const client = await pool.connect();
  try {
    const { searchParams } = new URL(req.url);
    const period = searchParams.get("period") || "daily";

    const statsRes = await client.query(
      `SELECT
         COALESCE(SUM(grand_total), 0) AS total_omset,
         COUNT(*) AS total_orders,
         COALESCE(SUM(paid_amount), 0) AS total_dp,
         COALESCE(SUM(GREATEST(grand_total - COALESCE(paid_amount, 0), 0)), 0) AS total_piutang
       FROM orders
       WHERE lini = $1 AND status_order <> 'Dibatalkan'`,
      [SL_LINI]
    );

    let trendSql = "";
    if (period === "yearly") {
      trendSql = `SELECT TO_CHAR(order_date, 'YYYY') AS date_label, TO_CHAR(order_date, 'YYYY') AS period_key,
                         COALESCE(SUM(grand_total), 0) AS omset, COUNT(id) AS order_count
                  FROM orders WHERE lini = $1 AND status_order <> 'Dibatalkan'
                  GROUP BY TO_CHAR(order_date, 'YYYY') ORDER BY period_key`;
    } else if (period === "monthly") {
      trendSql = `SELECT TO_CHAR(order_date, 'Mon YYYY') AS date_label, TO_CHAR(order_date, 'YYYY-MM') AS period_key,
                         COALESCE(SUM(grand_total), 0) AS omset, COUNT(id) AS order_count
                  FROM orders WHERE lini = $1 AND status_order <> 'Dibatalkan'
                  GROUP BY TO_CHAR(order_date, 'Mon YYYY'), TO_CHAR(order_date, 'YYYY-MM') ORDER BY period_key`;
    } else {
      trendSql = `SELECT TO_CHAR(order_date, 'DD Mon YYYY') AS date_label, order_date::text AS period_key,
                         COALESCE(SUM(grand_total), 0) AS omset, COUNT(id) AS order_count
                  FROM orders WHERE lini = $1 AND status_order <> 'Dibatalkan'
                  GROUP BY order_date ORDER BY order_date`;
    }
    const trendRes = await client.query(trendSql, [SL_LINI]);

    const topProducts = await client.query(
      `SELECT p.name, SUM(oi.quantity) AS total_qty, SUM(oi.subtotal) AS total_omset
       FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       JOIN products p ON oi.product_id = p.id
       WHERE o.lini = $1 AND o.status_order <> 'Dibatalkan'
       GROUP BY p.id, p.name
       ORDER BY total_qty DESC LIMIT 5`,
      [SL_LINI]
    );

    const topCustomers = await client.query(
      `SELECT c.name, c.phone, COUNT(o.id) AS total_orders, SUM(o.grand_total) AS total_omset
       FROM orders o JOIN customers c ON o.customer_id = c.id
       WHERE o.lini = $1 AND o.status_order <> 'Dibatalkan'
       GROUP BY c.id, c.name, c.phone
       ORDER BY total_omset DESC LIMIT 5`,
      [SL_LINI]
    );

    return NextResponse.json({
      kpis: {
        total_omset: Number(statsRes.rows[0]?.total_omset || 0),
        total_orders: Number(statsRes.rows[0]?.total_orders || 0),
        total_dp: Number(statsRes.rows[0]?.total_dp || 0),
        total_piutang: Number(statsRes.rows[0]?.total_piutang || 0),
      },
      trend: trendRes.rows,
      top_products: topProducts.rows,
      top_customers: topCustomers.rows,
    });
  } catch (error: any) {
    console.error("Gagal memuat dashboard Sekar Langit:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
