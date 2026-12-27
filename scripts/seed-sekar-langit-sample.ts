import { Pool, neonConfig } from "@neondatabase/serverless";
import ws from "ws";
import * as path from "path";
import * as dotenv from "dotenv";

dotenv.config({ path: path.resolve(process.cwd(), ".env.local") });
neonConfig.webSocketConstructor = ws;

import { SL_LINI } from "../lib/sekar-langit/constants";
import { nextSlInvoiceNo } from "../lib/sekar-langit/invoice-no";
import { getSlSettings } from "../lib/sekar-langit/settings";
import { postInvoiceCreated } from "../lib/sekar-langit/accounting";

async function seed() {
  const connectionString = process.env.DATABASE_URL || process.env.POSTGRES_URL;
  if (!connectionString) {
    console.error("DATABASE_URL atau POSTGRES_URL belum diisi.");
    process.exit(1);
  }

  const pool = new Pool({ connectionString });
  const client = await pool.connect();

  try {
    await client.query("BEGIN");

    // Cek idempotensi
    const existing = await client.query(
      `SELECT COUNT(*)::int AS cnt FROM orders WHERE lini = $1 AND order_notes LIKE '%[SAMPLE-SL]%'`,
      [SL_LINI]
    );
    if (existing.rows[0].cnt > 0) {
      console.log(`Data sample Sekar Langit sudah ada (${existing.rows[0].cnt} order). Dilewati agar tidak duplikat.`);
      await client.query("ROLLBACK");
      return;
    }

    // Tambah pelanggan sample tambahan (idempoten)
    const extraCustomers = [
      {
        name: "PT Telkom Bandung",
        phone: "081220001101",
        type: "Instansi",
        address: "Jl. Japati No. 1, Sadang Serang, Bandung",
        notes: "Klien korporat meeting rutin",
      },
      {
        name: "Bapak Hendra Wijaya",
        phone: "081320002202",
        type: "Personal",
        address: "Jl. Setiabudi No. 88, Bandung",
        notes: "Acara syukuran keluarga",
      },
      {
        name: "SMA Negeri 3 Bandung",
        phone: "081220003303",
        type: "Instansi",
        address: "Jl. Belitung No. 8, Bandung",
        notes: "Snack box & makan siang guru",
      },
    ];

    for (const c of extraCustomers) {
      await client.query(
        `INSERT INTO customers (name, phone, type, address, notes, lini, status)
         SELECT $1::varchar, $2::varchar, $3::varchar, $4::text, $5::text, $6::varchar, 'Aktif'
         WHERE NOT EXISTS (
           SELECT 1 FROM customers WHERE lini = $6::varchar AND phone = $2::varchar
         )`,
        [c.name, c.phone, c.type, c.address, c.notes, SL_LINI]
      );
    }

    const custRes = await client.query(`SELECT id, name, phone, address FROM customers WHERE lini = $1`, [SL_LINI]);
    const prodRes = await client.query(`SELECT id, sku, name, price FROM products WHERE lini = $1`, [SL_LINI]);
    const kasRes = await client.query(
      `SELECT id, nama_rekening, nama_bank FROM kas_bank WHERE lini = $1 AND is_active = true ORDER BY is_payment_default DESC, id ASC`,
      [SL_LINI]
    );

    if (custRes.rows.length === 0 || prodRes.rows.length === 0) {
      throw new Error("Pelanggan atau produk Sekar Langit belum ada. Jalankan npm run migrate:sekar-langit terlebih dahulu.");
    }

    const custByPhone = new Map<string, any>(custRes.rows.map((r: any) => [r.phone, r]));
    const prodBySku = new Map<string, any>(prodRes.rows.map((r: any) => [r.sku, r]));
    const bcaId = kasRes.rows.find((k: any) => (k.nama_bank || "").toLowerCase().includes("bca"))?.id || kasRes.rows[0]?.id || null;
    const mandiriId = kasRes.rows.find((k: any) => (k.nama_bank || "").toLowerCase().includes("mandiri"))?.id || bcaId;

    const settings = await getSlSettings(client);
    const mode = settings.accountingMode;

    const daysAgo = (d: number) => {
      const dt = new Date();
      dt.setDate(dt.getDate() - d);
      return dt.toISOString().slice(0, 10);
    };

    const sampleOrders = [
      {
        phone: "081234500364",
        orderDate: daysAgo(18),
        deliveryDate: daysAgo(16),
        dueDate: daysAgo(15),
        shippingFee: 100000,
        discount: 0,
        paidRatio: 1.0,
        kasBankId: bcaId,
        notes: "[SAMPLE-SL] Pengiriman area parkir masjid Al-Jabbar jam 10.00",
        items: [
          { sku: "SL-S1", qty: 50 },
          { sku: "SL-SB1", qty: 50 },
        ],
      },
      {
        phone: "081220001101",
        orderDate: daysAgo(14),
        deliveryDate: daysAgo(12),
        dueDate: daysAgo(7),
        shippingFee: 75000,
        discount: 50000,
        paidRatio: 1.0,
        kasBankId: mandiriId,
        notes: "[SAMPLE-SL] Rapat tahunan divisi IT lantai 3",
        items: [
          { sku: "SL-S4", qty: 40 },
          { sku: "SL-CB1", qty: 40 },
        ],
      },
      {
        phone: "081298760001",
        orderDate: daysAgo(10),
        deliveryDate: daysAgo(5),
        dueDate: daysAgo(2),
        shippingFee: 150000,
        discount: 100000,
        paidRatio: 0.5,
        kasBankId: bcaId,
        notes: "[SAMPLE-SL] Acara pengajian akbar, DP 50% diterima",
        items: [
          { sku: "SL-PR1", qty: 100 },
          { sku: "SL-SB2", qty: 100 },
        ],
      },
      {
        phone: "081322110045",
        orderDate: daysAgo(6),
        deliveryDate: daysAgo(2),
        dueDate: daysAgo(-3),
        shippingFee: 50000,
        discount: 0,
        paidRatio: 0.4,
        kasBankId: bcaId,
        notes: "[SAMPLE-SL] Acara arisan keluarga besar",
        items: [
          { sku: "SL-S2", qty: 30 },
          { sku: "SL-S3", qty: 20 },
        ],
      },
      {
        phone: "081320002202",
        orderDate: daysAgo(3),
        deliveryDate: daysAgo(-2),
        dueDate: daysAgo(-5),
        shippingFee: 100000,
        discount: 0,
        paidRatio: 0,
        kasBankId: null,
        notes: "[SAMPLE-SL] Prasmanan syukuran rumah baru, belum bayar",
        items: [
          { sku: "SL-PR2", qty: 60 },
        ],
      },
      {
        phone: "081220003303",
        orderDate: daysAgo(1),
        deliveryDate: daysAgo(-4),
        dueDate: daysAgo(-7),
        shippingFee: 50000,
        discount: 25000,
        paidRatio: 0,
        kasBankId: null,
        notes: "[SAMPLE-SL] Konsumsi rapat komite sekolah",
        items: [
          { sku: "SL-S5", qty: 35 },
          { sku: "SL-SB1", qty: 35 },
        ],
      },
    ];

    let createdCount = 0;
    for (const so of sampleOrders) {
      const cust = custByPhone.get(so.phone) || custRes.rows[0];
      const invoiceNo = await nextSlInvoiceNo(client);

      let itemsSubtotal = 0;
      const items = so.items
        .map((it) => {
          const p = prodBySku.get(it.sku);
          if (!p) return null;
          const price = Number(p.price);
          const subtotal = price * it.qty;
          itemsSubtotal += subtotal;
          return { product_id: Number(p.id), qty: it.qty, price, subtotal };
        })
        .filter(Boolean) as { product_id: number; qty: number; price: number; subtotal: number }[];

      if (items.length === 0) continue;

      const grandTotal = Math.max(0, itemsSubtotal + so.shippingFee - so.discount);
      const paidAmount = Math.round(grandTotal * so.paidRatio);

      const orderRes = await client.query(
        `INSERT INTO orders (
           customer_id, order_date, delivery_date, due_date, venue, order_notes,
           status_order, status_payment, grand_total, shipping_fee, discount,
           paid_amount, invoice_no, no_struk, lini, input_source, dp_accounting_mode
         ) VALUES (
           $1, $2, $3, $4, $5, $6,
           'Aktif', 'Belum Lunas', $7, $8, $9,
           0, $10, $10, $11, 'manual', $12
         ) RETURNING id`,
        [
          cust.id,
          so.orderDate,
          so.deliveryDate,
          so.dueDate,
          cust.address || "Bandung",
          so.notes,
          grandTotal,
          so.shippingFee,
          so.discount,
          invoiceNo,
          SL_LINI,
          mode,
        ]
      );
      const orderId = Number(orderRes.rows[0].id);

      for (const it of items) {
        await client.query(
          `INSERT INTO order_items (order_id, product_id, price, quantity, discount, subtotal)
           VALUES ($1, $2, $3, $4, 0, $5)`,
          [orderId, it.product_id, it.price, it.qty, it.subtotal]
        );
      }

      const posted = await postInvoiceCreated(client, {
        orderId,
        invoiceNo,
        invoiceDate: so.orderDate,
        itemsSubtotal,
        shippingFee: so.shippingFee,
        discount: so.discount,
        paidAmount,
        kasBankId: so.kasBankId ? Number(so.kasBankId) : null,
        mode,
      });

      if (paidAmount > 0) {
        await client.query(
          `INSERT INTO order_payments (order_id, lini, payment_date, amount, kas_bank_id, journal_id, notes, created_by)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            orderId,
            SL_LINI,
            so.orderDate,
            posted.paid,
            so.kasBankId ? Number(so.kasBankId) : null,
            posted.firstJournalId,
            so.paidRatio >= 1 ? "Pelunasan penuh [SAMPLE-SL]" : "Pembayaran DP [SAMPLE-SL]",
            "seed-script",
          ]
        );
      }

      await client.query(
        `UPDATE orders
         SET paid_amount = $1, status_payment = $2, journal_id = $3, updated_at = NOW()
         WHERE id = $4`,
        [posted.paid, posted.status, posted.firstJournalId, orderId]
      );

      createdCount++;
      console.log(`Created ${invoiceNo} — ${cust.name} — Total: Rp ${grandTotal.toLocaleString("id-ID")} — Paid: Rp ${posted.paid.toLocaleString("id-ID")} (${posted.status})`);
    }

    await client.query("COMMIT");
    console.log(`\nSeed sample Sekar Langit selesai! (${createdCount} order dibuat)`);
  } catch (error) {
    await client.query("ROLLBACK").catch(() => {});
    console.error("Gagal seed sample Sekar Langit:", error);
    process.exit(1);
  } finally {
    client.release();
    await pool.end();
  }
}

seed();
