import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import pool from "@/lib/db";
import { ensureCustomerSourcesSchema } from "@/lib/siap-saji/customer-sources";

export async function GET(req: NextRequest) {
  const { searchParams: p } = new URL(req.url);
  const page = Math.max(1, Number(p.get("page") || 1));
  const limit = Math.min(100, Number(p.get("limit") || 20));
  const offset = (page - 1) * limit;
  const search = p.get("search") || "";
  const status_order = p.get("status_order") || "";
  const status_payment = p.get("status_payment") || "";
  const channel_id = p.get("channel_id") || "";
  const source_id = p.get("source_id") || "";
  const product_id = p.get("product_id") || "";
  const date_from = p.get("date_from") || "";
  const date_to = p.get("date_to") || "";
  const sort_by = p.get("sort_by") || "order_date";
  const sort_dir = (p.get("sort_dir") || "desc").toLowerCase() === "asc" ? "ASC" : "DESC";

  let orderColumn = "o.delivery_date";
  if (sort_by === "delivery_date" || sort_by === "date") orderColumn = "o.delivery_date";
  else if (sort_by === "order_date") orderColumn = "o.order_date";
  else if (sort_by === "no_struk") orderColumn = "o.no_struk";
  else if (sort_by === "customer_name" || sort_by === "name") orderColumn = "c.name";
  else if (sort_by === "customer_phone" || sort_by === "phone") orderColumn = "c.phone";
  else if (sort_by === "area_kecamatan" || sort_by === "kecamatan") orderColumn = "COALESCE(ao.kecamatan, ac.kecamatan, '-')";
  else if (sort_by === "channel_name" || sort_by === "channel") orderColumn = "ch.name";
  else if (sort_by === "grand_total" || sort_by === "total") orderColumn = "o.grand_total";
  else if (sort_by === "payment_bank" || sort_by === "rekening") orderColumn = "o.payment_bank";
  else if (sort_by === "status_payment" || sort_by === "status") orderColumn = "o.status_payment";
  else if (sort_by === "id" || sort_by === "no") orderColumn = "o.id";

  const wheres: string[] = ["o.lini = 'siap_saji'"];
  const vals: any[] = [];
  let idx = 1;

  if (search) {
    wheres.push(`(c.name ILIKE $${idx} OR o.no_struk ILIKE $${idx} OR c.phone ILIKE $${idx})`);
    vals.push(`%${search}%`);
    idx++;
  }
  if (status_order) {
    wheres.push(`o.status_order = $${idx}`);
    vals.push(status_order);
    idx++;
  }
  if (status_payment) {
    wheres.push(`o.status_payment = $${idx}`);
    vals.push(status_payment);
    idx++;
  }
  if (channel_id) {
    wheres.push(`o.channel_id = $${idx}`);
    vals.push(Number(channel_id));
    idx++;
  }
  if (source_id) {
    wheres.push(`c.source_id = $${idx}`);
    vals.push(Number(source_id));
    idx++;
  }
  if (product_id) {
    wheres.push(`EXISTS (SELECT 1 FROM order_items oi WHERE oi.order_id = o.id AND oi.product_id = $${idx})`);
    vals.push(Number(product_id));
    idx++;
  }
  if (date_from) {
    wheres.push(`o.delivery_date >= $${idx}`);
    vals.push(date_from);
    idx++;
  }
  if (date_to) {
    wheres.push(`o.delivery_date <= $${idx}`);
    vals.push(date_to);
    idx++;
  }

  const whereSql = wheres.length ? "WHERE " + wheres.join(" AND ") : "";

  const client = await pool.connect();
  try {
    await ensureCustomerSourcesSchema(client);
    const todayStr = new Date().toISOString().split("T")[0];

    const [countRes, dataRes, statsRes] = await Promise.all([
      client.query(`SELECT COUNT(*) FROM orders o JOIN customers c ON o.customer_id = c.id ${whereSql}`, vals),
      client.query(
        `SELECT 
          o.*,
          COALESCE(o.shipping_status, 'Menunggu') AS shipping_status,
          c.name AS customer_name,
          c.phone AS customer_phone,
          COALESCE(NULLIF(o.venue, ''), c.address) AS customer_address,
          COALESCE(NULLIF(o.patokan, ''), c.patokan) AS customer_patokan,
          COALESCE(o.area_id, c.area_id) AS area_id,
          COALESCE(ao.kecamatan, ac.kecamatan, '-') AS area_kecamatan,
          COALESCE(ao.kota, ac.kota, '-') AS area_kota,
          ch.name AS channel_name,
          u.name AS pic_name,
          dr.name AS driver_name,
          (
            SELECT json_agg(
              json_build_object(
                'id', oi.id,
                'product_id', oi.product_id,
                'product_name', pr.name,
                'sku', pr.sku,
                'is_half_portion', pr.is_half_portion,
                'price', oi.price,
                'quantity', oi.quantity,
                'discount', oi.discount,
                'subtotal', oi.subtotal,
                'notes', oi.notes
              )
            )
            FROM order_items oi
            LEFT JOIN products pr ON oi.product_id = pr.id
            WHERE oi.order_id = o.id
          ) AS items
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        LEFT JOIN channels ch ON o.channel_id = ch.id
        LEFT JOIN areas ao ON o.area_id = ao.id
        LEFT JOIN areas ac ON c.area_id = ac.id
        LEFT JOIN users u ON o.pic_id = u.id
        LEFT JOIN drivers dr ON o.driver_id = dr.id
        ${whereSql}
        ORDER BY ${orderColumn} ${sort_dir}, o.id ${sort_dir}
        LIMIT $${idx} OFFSET $${idx + 1}`,
        [...vals, limit, offset]
      ),
      client.query(`
        SELECT 
          COALESCE(SUM(CASE WHEN o.status_order <> 'Dibatalkan' THEN o.grand_total ELSE 0 END), 0) AS total_penjualan,
          COUNT(CASE WHEN o.status_order <> 'Dibatalkan' THEN 1 END) AS total_orders,
          COUNT(CASE WHEN o.status_order <> 'Dibatalkan' AND o.delivery_date = '${todayStr}' THEN 1 END) AS orders_today
        FROM orders o
        JOIN customers c ON o.customer_id = c.id
        ${whereSql}
      `, vals),
    ]);

    const total = Number(countRes.rows[0].count);
    return NextResponse.json({
      data: dataRes.rows,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
      summary: {
        total_penjualan: Number(statsRes.rows[0].total_penjualan),
        total_orders: Number(statsRes.rows[0].total_orders),
        orders_today: Number(statsRes.rows[0].orders_today),
      },
    });
  } catch (error: any) {
    console.error("Gagal mengambil daftar order Siap Saji:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function POST(req: NextRequest) {
  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id || null;

  const body = await req.json();
  const {
    channel_id,
    customer_id,
    customer_name,
    customer_phone,
    source_id,
    address,
    patokan,
    area_id,
    order_date,
    delivery_date,
    departure_time,
    arrival_time,
    shipping_fee,
    discount,
    discount_type,
    discount_value,
    payment_bank_id,
    driver_id,
    order_notes,
    items,
  } = body;

  if (!channel_id) {
    return NextResponse.json({ error: "Channel penjualan wajib dipilih." }, { status: 400 });
  }
  if (!items || !Array.isArray(items) || items.length === 0) {
    return NextResponse.json({ error: "Order harus memiliki minimal 1 item produk." }, { status: 400 });
  }

  const todayStr = new Date().toISOString().split("T")[0];
  const finalOrderDate = order_date || todayStr;
  const finalDeliveryDate = delivery_date || todayStr;

  const client = await pool.connect();
  try {
    await client.query("BEGIN");

    // 1. Resolve Customer
    let finalCustomerId = customer_id;
    if (finalCustomerId === "new" || !finalCustomerId) {
      if (!customer_name || !customer_phone || !area_id) {
        await client.query("ROLLBACK");
        return NextResponse.json(
          { error: "Nama, No Telepon, dan Kecamatan wajib diisi untuk customer baru." },
          { status: 400 }
        );
      }
      
      // Clean and normalize phone number (e.g. convert 62812... or 812... to 0812...)
      const rawPhone = String(customer_phone).trim();
      const normPhone = rawPhone.replace(/\D/g, "").replace(/^62/, "0").replace(/^(?!0)/, "0");
      const altPhone62 = "62" + normPhone.slice(1);

      const existRes = await client.query(
        `SELECT id FROM customers 
         WHERE phone = $1 OR phone = $2 OR phone = $3 
            OR regexp_replace(phone, '\\D', '', 'g') = $4 
            OR regexp_replace(phone, '\\D', '', 'g') = $5`,
        [rawPhone, normPhone, altPhone62, normPhone, altPhone62]
      );

      if (existRes.rows.length > 0) {
        finalCustomerId = existRes.rows[0].id;
        // Update customer details if provided
        await client.query(
          `UPDATE customers 
           SET name = $1, phone = $2, address = COALESCE($3, address), patokan = COALESCE($4, patokan), area_id = COALESCE($5, area_id), source_id = COALESCE($6, source_id), lini = 'siap_saji'
           WHERE id = $7`,
          [customer_name.trim(), normPhone, address || null, patokan || null, area_id ? Number(area_id) : null, source_id ? Number(source_id) : null, finalCustomerId]
        );
      } else {
        const insCustRes = await client.query(
          `INSERT INTO customers (name, phone, type, address, patokan, area_id, source_id, lini, status)
           VALUES ($1, $2, 'Personal', $3, $4, $5, $6, 'siap_saji', 'Aktif')
           RETURNING id`,
          [customer_name.trim(), normPhone, address || null, patokan || null, area_id ? Number(area_id) : null, source_id ? Number(source_id) : null]
        );
        finalCustomerId = insCustRes.rows[0].id;
      }
    }

    // Ensure customer_addresses table exists safely (without wipeout)
    await client.query(`
      CREATE TABLE IF NOT EXISTS customer_addresses (
        id BIGSERIAL PRIMARY KEY,
        customer_id BIGINT REFERENCES customers(id) ON DELETE CASCADE,
        label VARCHAR(100) DEFAULT 'Alamat',
        address TEXT NOT NULL,
        patokan TEXT,
        area_id BIGINT REFERENCES areas(id) ON DELETE SET NULL,
        is_default BOOLEAN DEFAULT false,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      );
    `);

    // Safely record address to customer_addresses if provided, without duplicates
    if (address && address.trim()) {
      const existAddrRes = await client.query(
        `SELECT id FROM customer_addresses 
         WHERE customer_id = $1 AND LOWER(TRIM(address)) = LOWER(TRIM($2))
         LIMIT 1`,
        [finalCustomerId, address.trim()]
      );

      if (existAddrRes.rows.length === 0) {
        await client.query(
          `INSERT INTO customer_addresses (customer_id, label, address, patokan, area_id, is_default)
           VALUES ($1, 'Alamat', $2, $3, $4, true)`,
          [finalCustomerId, address.trim(), patokan || null, area_id ? Number(area_id) : null]
        );
      }

      // Update customer latest active address & area
      await client.query(
        `UPDATE customers 
         SET address = $1, patokan = COALESCE($2, patokan), area_id = COALESCE($3, area_id)
         WHERE id = $4`,
        [address.trim(), patokan || null, area_id ? Number(area_id) : null, finalCustomerId]
      );
    }

    // 2. Lookup Area Snapshot for Zone
    let snapshotZone = "dalam_kota";
    const areaRes = await client.query(
      "SELECT a.id, a.shipping_zone FROM areas a WHERE a.id = $1",
      [area_id ? Number(area_id) : 0]
    );
    if (areaRes.rows.length > 0) {
      snapshotZone = areaRes.rows[0].shipping_zone;
    } else {
      const custAreaRes = await client.query(
        "SELECT a.id, a.shipping_zone FROM customers c JOIN areas a ON c.area_id = a.id WHERE c.id = $1",
        [finalCustomerId]
      );
      if (custAreaRes.rows.length > 0) {
        snapshotZone = custAreaRes.rows[0].shipping_zone;
      }
    }

    // 3. Resolve Shipping Fee & Auto-Save History
    let finalShippingFee = Number(shipping_fee);
    if (isNaN(finalShippingFee)) {
      const custAreaRes = await client.query("SELECT area_id FROM customers WHERE id = $1", [finalCustomerId]);
      const custAreaId = custAreaRes.rows[0]?.area_id;
      if (custAreaId) {
        const feeRes = await client.query("SELECT public.get_shipping_fee($1, $2) AS fee", [custAreaId, Number(channel_id)]);
        finalShippingFee = Number(feeRes.rows[0]?.fee || 0);
      } else {
        finalShippingFee = 0;
      }
    } else if (finalShippingFee >= 0) {
      // Auto-save history so next order for this area automatically inherits this custom shipping fee
      const custAreaRes = await client.query("SELECT area_id FROM customers WHERE id = $1", [finalCustomerId]);
      const custAreaId = custAreaRes.rows[0]?.area_id;
      if (custAreaId) {
        await client.query(
          `INSERT INTO area_channel_shipping (area_id, channel_id, shipping_fee, is_active, notes, updated_at)
           VALUES ($1, $2, $3, true, 'Auto-saved from order history', NOW())
           ON CONFLICT (area_id, channel_id)
           DO UPDATE SET shipping_fee = EXCLUDED.shipping_fee, updated_at = NOW()`,
          [custAreaId, Number(channel_id), finalShippingFee]
        );
      }
    }

    // 4. Resolve Bank Account Details & Status Payment
    const statusPaymentInput = body.status_payment || (payment_bank_id ? "Lunas" : "Belum Lunas");
    const isLunas = statusPaymentInput === "Lunas";

    let paymentBankName = isLunas ? "BCA" : "Belum Bayar";
    let paymentAccountNo = isLunas ? "2832835545" : "-";
    let kasBankId = isLunas ? payment_bank_id : null;

    if (isLunas) {
      if (kasBankId) {
        const kasRes = await client.query("SELECT * FROM kas_bank WHERE id = $1", [kasBankId]);
        if (kasRes.rows.length > 0) {
          paymentBankName = kasRes.rows[0].nama_bank || kasRes.rows[0].nama_rekening;
          paymentAccountNo = kasRes.rows[0].no_rekening || "";
        }
      } else {
        const defKasRes = await client.query(
          "SELECT * FROM kas_bank WHERE lini = 'siap_saji' AND is_payment_default = true LIMIT 1"
        );
        if (defKasRes.rows.length > 0) {
          kasBankId = defKasRes.rows[0].id;
          paymentBankName = defKasRes.rows[0].nama_bank || defKasRes.rows[0].nama_rekening;
          paymentAccountNo = defKasRes.rows[0].no_rekening || "";
        }
      }
    }

    // 5. Generate Atomic Struk Counter (SI.YYYY.MM.XXXXX)
    const [yearStr, monthStr] = finalDeliveryDate.split("-");
    const counterKey = `ss_struk_counter_${yearStr}_${monthStr}`;

    const settingRes = await client.query("SELECT value FROM settings WHERE key = $1 FOR UPDATE", [counterKey]);
    let currentCounter = 0;
    if (settingRes.rows.length > 0) {
      currentCounter = Number(settingRes.rows[0].value || 0);
    }
    const nextCounter = currentCounter + 1;
    await client.query(
      `INSERT INTO settings (key, value, updated_at) VALUES ($1, $2, NOW())
       ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
      [counterKey, String(nextCounter)]
    );

    const padCounter = String(nextCounter).padStart(5, "0");
    const noStruk = `SI.${yearStr}.${monthStr}.${padCounter}`;

    // 6. Calculate Grand Total
    const itemsSubtotal = items.reduce((sum: number, it: any) => {
      const qty = Number(it.quantity || 1);
      const prc = Number(it.price || 0);
      const disc = Number(it.discount || 0);
      return sum + (prc * qty - disc);
    }, 0);

    const orderDiscount = Number(discount || 0);
    const orderDiscountType = discount_type || "nominal";
    const orderDiscountValue = Number(discount_value || 0);
    const grandTotal = Math.max(0, itemsSubtotal - orderDiscount + finalShippingFee);

    // Check Repeat Customer
    const prevOrdersRes = await client.query(
      "SELECT COUNT(*) FROM orders WHERE customer_id = $1 AND status_order <> 'Dibatalkan'",
      [finalCustomerId]
    );
    const jenisOrder = Number(prevOrdersRes.rows[0].count) > 0 ? "Repeat Order" : "New Order";

    // 7. Insert Order
    const insOrderRes = await client.query(
      `INSERT INTO orders (
        customer_id, pic_id, lini, channel_id, driver_id, no_struk, order_date, delivery_date,
        departure_time, arrival_time, venue, patokan, area_id, order_notes, status_order, status_payment,
        shipping_fee, discount, discount_type, discount_value, shipping_zone, grand_total, payment_bank, payment_account,
        input_source, jenis_order, closing_date
      )
      VALUES ($1, $2, 'siap_saji', $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13, 'Aktif', $14, $15, $16, $17, $18, $19, $20, $21, $22, 'manual', $23, $24)
      RETURNING *`,
      [
        finalCustomerId,
        userId,
        Number(channel_id),
        driver_id ? Number(driver_id) : null,
        noStruk,
        finalOrderDate,
        finalDeliveryDate,
        departure_time || "06:30",
        arrival_time || "07:00",
        address || null,
        patokan || null,
        area_id ? Number(area_id) : null,
        order_notes || null,
        statusPaymentInput,
        finalShippingFee,
        orderDiscount,
        orderDiscountType,
        orderDiscountValue,
        snapshotZone,
        grandTotal,
        paymentBankName,
        paymentAccountNo,
        jenisOrder,
        finalOrderDate,
      ]
    );
    const orderId = insOrderRes.rows[0].id;

    // 8. Insert Order Items
    for (const it of items) {
      const qty = Number(it.quantity || 1);
      const prc = Number(it.price || 0);
      const disc = Number(it.discount || 0);
      const subtotal = prc * qty - disc;
      await client.query(
        `INSERT INTO order_items (order_id, product_id, price, quantity, discount, subtotal, notes)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [orderId, Number(it.product_id), prc, qty, disc, subtotal, it.notes || null]
      );
    }

    // 9. Accounting Journal & Kas Mutasi
    // Lookup Accounts:
    // 4-1001 Pendapatan Penjualan SS, 4-1002 Pendapatan Ongkir SS, 4-40100 Diskon Penjualan
    const coaAccountsRes = await client.query(
      "SELECT id, kode_akun FROM coa WHERE kode_akun IN ('4-1001', '4-1002', '4-40100') AND lini = 'siap_saji'"
    );
    const coaMap: Record<string, number> = {};
    for (const r of coaAccountsRes.rows) {
      coaMap[r.kode_akun] = Number(r.id);
    }
    const salesCoaId = coaMap["4-1001"];
    const ongkirCoaId = coaMap["4-1002"];
    const discountCoaId = coaMap["4-40100"];

    let debitId: number | null = null;
    if (!isLunas) {
      const piutangRes = await client.query(
        "SELECT id FROM coa WHERE kode_akun IN ('1-1004', '1-0004') AND lini = 'siap_saji' LIMIT 1"
      );
      if (piutangRes.rows.length > 0) debitId = piutangRes.rows[0].id;
    } else {
      // Look up kas_bank record directly for coa_id
      if (kasBankId) {
        const kbRes = await client.query("SELECT coa_id FROM kas_bank WHERE id = $1", [kasBankId]);
        if (kbRes.rows.length > 0 && kbRes.rows[0].coa_id) {
          debitId = Number(kbRes.rows[0].coa_id);
        }
      }
      if (!debitId) {
        let targetDebitKodes: string[] = ["1-0002", "1-1002"]; // default BCA
        if (paymentBankName.toUpperCase().includes("MANDIRI")) targetDebitKodes = ["1-0003", "1-1003"];
        else if (paymentBankName.toUpperCase().includes("KAS")) targetDebitKodes = ["1-0001", "1-1001"];
        else if (paymentBankName.toUpperCase().includes("CIMB")) targetDebitKodes = ["1-0004", "1-1004"];

        const coaDebitRes = await client.query(
          "SELECT id FROM coa WHERE kode_akun = ANY($1) AND lini = 'siap_saji' LIMIT 1",
          [targetDebitKodes]
        );
        if (coaDebitRes.rows.length > 0) debitId = coaDebitRes.rows[0].id;
      }
    }

    if (!debitId) {
      const fallbackRes = await client.query(
        "SELECT id FROM coa WHERE kode_akun LIKE '1-%' AND lini = 'siap_saji' ORDER BY id ASC LIMIT 1"
      );
      if (fallbackRes.rows.length > 0) debitId = fallbackRes.rows[0].id;
    }

    if (debitId && salesCoaId) {
      let primaryJournalId: number | null = null;

      // 1. Jurnal Penjualan Produk (Kredit: 4-1001 Pendapatan Penjualan SS)
      if (itemsSubtotal > 0) {
        const jRes = await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'penjualan', $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            finalOrderDate,
            orderId,
            noStruk,
            debitId,
            salesCoaId,
            itemsSubtotal,
            `Penjualan Siap Saji ${noStruk} - ${isLunas ? paymentBankName : "Belum Bayar (Piutang)"}`,
          ]
        );
        primaryJournalId = Number(jRes.rows[0].id);
      }

      // 2. Jurnal Ongkos Kirim (Kredit: 4-1002 Pendapatan Ongkir SS)
      if (finalShippingFee > 0 && ongkirCoaId) {
        const jOngkirRes = await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'penjualan', $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            finalOrderDate,
            orderId,
            noStruk,
            debitId,
            ongkirCoaId,
            finalShippingFee,
            `Pendapatan Ongkir SS ${noStruk}`,
          ]
        );
        if (!primaryJournalId) primaryJournalId = Number(jOngkirRes.rows[0].id);
      }

      // 3. Jurnal Diskon Penjualan (Debet: 4-40100 Diskon Penjualan, Kredit: Kas/Bank/Piutang)
      if (orderDiscount > 0 && discountCoaId) {
        await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'penjualan', $2, $3, $4, $5, $6, $7)`,
          [
            finalOrderDate,
            orderId,
            noStruk,
            discountCoaId,
            debitId,
            orderDiscount,
            `Diskon Penjualan SS ${noStruk}`,
          ]
        );
      }

      if (primaryJournalId) {
        await client.query("UPDATE orders SET journal_id = $1 WHERE id = $2", [primaryJournalId, orderId]);
      }
    }

    // Kas Mutasi (Hanya dicatat jika pembayaran sudah Lunas)
    if (isLunas && kasBankId) {
      await client.query(
        `INSERT INTO kas_mutasi (kas_bank_id, lini, mutasi_date, jenis, nominal, ref_type, ref_id, keterangan)
         VALUES ($1, 'siap_saji', $2, 'Masuk', $3, 'penjualan', $4, $5)`,
        [kasBankId, finalOrderDate, grandTotal, orderId, `Penjualan SS ${noStruk}`]
      );
      await client.query(
        "UPDATE kas_bank SET saldo_kini = saldo_kini + $1, updated_at = NOW() WHERE id = $2",
        [grandTotal, kasBankId]
      );
    }

    await client.query("COMMIT");

    // Auto-refresh RFM materialized view after order creation
    try {
      try {
        await client.query("REFRESH MATERIALIZED VIEW CONCURRENTLY public.rfm_scores");
      } catch {
        await client.query("REFRESH MATERIALIZED VIEW public.rfm_scores");
      }
      const nowStr = new Date().toISOString();
      await client.query(
        `INSERT INTO settings (key, value, updated_at) VALUES ('rfm_last_refresh', $1, NOW())
         ON CONFLICT (key) DO UPDATE SET value = $1, updated_at = NOW()`,
        [nowStr]
      );
    } catch (rfmErr) {
      console.error("Gagal auto-refresh RFM setelah buat order:", rfmErr);
    }

    return NextResponse.json(insOrderRes.rows[0], { status: 201 });
  } catch (error: any) {
    await client.query("ROLLBACK");
    console.error("Gagal menyimpan order Siap Saji:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}
