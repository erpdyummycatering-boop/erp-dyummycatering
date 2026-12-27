// Route: /api/siap-saji/orders/[id] - Updated with payment_bank and payment_account fix
import { NextRequest, NextResponse } from "next/server";
import { getServerSession } from "next-auth/next";
import { authOptions } from "@/lib/auth";
import pool from "@/lib/db";

export async function GET(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const orderId = Number(id);
  if (isNaN(orderId)) {
    return NextResponse.json({ error: "ID order tidak valid" }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const orderRes = await client.query(
      `SELECT 
        o.*,
        c.name AS customer_name,
        c.phone AS customer_phone,
        COALESCE(NULLIF(o.venue, ''), c.address) AS customer_address,
        COALESCE(NULLIF(o.patokan, ''), c.patokan) AS customer_patokan,
        COALESCE(o.area_id, c.area_id) AS area_id,
        COALESCE(ao.kecamatan, ac.kecamatan, '-') AS area_kecamatan,
        COALESCE(ao.kota, ac.kota, '-') AS area_kota,
        ch.name AS channel_name,
        u.name AS pic_name,
        cb.name AS cancelled_by_name,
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
      LEFT JOIN users cb ON o.cancelled_by = cb.id
      WHERE o.id = $1 AND o.lini = 'siap_saji'`,
      [orderId]
    );

    if (orderRes.rows.length === 0) {
      return NextResponse.json({ error: "Order tidak ditemukan" }, { status: 404 });
    }

    return NextResponse.json(orderRes.rows[0]);
  } catch (error: any) {
    console.error("Gagal mengambil detail order:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PUT(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const orderId = Number(id);
  if (isNaN(orderId)) {
    return NextResponse.json({ error: "ID order tidak valid" }, { status: 400 });
  }

  const client = await pool.connect();
  try {
    const body = await req.json();
    const {
      channel_id,
      kas_bank_id,
      delivery_date,
      customer_name,
      customer_phone,
      customer_address,
      customer_patokan,
      area_id,
      shipping_fee,
      discount,
      discount_type,
      discount_value,
      items,
    } = body;

    if (!customer_name || !customer_phone) {
      return NextResponse.json({ error: "Nama dan No WhatsApp pelanggan wajib diisi." }, { status: 400 });
    }

    if (!items || !Array.isArray(items) || items.length === 0) {
      return NextResponse.json({ error: "Order wajib memiliki minimal 1 item produk." }, { status: 400 });
    }

    await client.query("BEGIN");

    // 1. Verify Order Exists
    const existingOrderRes = await client.query("SELECT * FROM orders WHERE id = $1 AND lini = 'siap_saji' FOR UPDATE", [orderId]);
    if (existingOrderRes.rows.length === 0) {
      await client.query("ROLLBACK");
      return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
    }
    const existingOrder = existingOrderRes.rows[0];

    // 2. Resolve Customer (Update or Link Existing Customer by Phone)
    let finalCustomerId = existingOrder.customer_id;
    const cleanPhone = String(customer_phone).trim().replace(/[^0-9]/g, "");

    const phoneCheckRes = await client.query(
      "SELECT id FROM customers WHERE phone = $1 AND id <> $2 AND lini = 'siap_saji' LIMIT 1",
      [cleanPhone, existingOrder.customer_id]
    );

    if (phoneCheckRes.rows.length > 0) {
      finalCustomerId = phoneCheckRes.rows[0].id;
      await client.query(
        `UPDATE customers
         SET name = COALESCE(NULLIF($1, ''), name)
         WHERE id = $2`,
        [customer_name, finalCustomerId]
      );
    } else {
      await client.query(
        `UPDATE customers
         SET name = $1, phone = $2
         WHERE id = $3`,
        [customer_name, cleanPhone, finalCustomerId]
      );
    }

    // Record address to customer_addresses if not exists yet
    if (customer_address && customer_address.trim()) {
      const existAddrRes = await client.query(
        `SELECT id FROM customer_addresses 
         WHERE customer_id = $1 AND LOWER(TRIM(address)) = LOWER(TRIM($2))
         LIMIT 1`,
        [finalCustomerId, customer_address.trim()]
      );
      if (existAddrRes.rows.length === 0) {
        await client.query(
          `INSERT INTO customer_addresses (customer_id, label, address, patokan, area_id, is_default)
           VALUES ($1, 'Alamat', $2, $3, $4, false)`,
          [finalCustomerId, customer_address.trim(), customer_patokan || null, area_id ? Number(area_id) : null]
        );
      }
    }

    // 3. Calculate Item Subtotals & Order Totals
    let itemsTotal = 0;
    const processedItems = items.map((it: any) => {
      const pId = Number(it.product_id);
      const qty = Math.max(1, Number(it.quantity || 1));
      const price = Number(it.price || 0);
      const subtotal = qty * price;
      itemsTotal += subtotal;
      return {
        product_id: pId,
        price,
        quantity: qty,
        subtotal,
        notes: it.notes ? String(it.notes).trim() : "",
      };
    });

    const shipFee = Number(shipping_fee || 0);
    const discVal = Number(discount || 0);
    const discType = discount_type || "nominal";
    const discInputVal = Number(discount_value || 0);
    const grandTotal = Math.max(0, itemsTotal + shipFee - discVal);

    const statusPaymentInput = body.status_payment !== undefined 
      ? body.status_payment 
      : (existingOrder.status_payment || (kas_bank_id ? "Lunas" : "Belum Lunas"));
    const isLunas = statusPaymentInput === "Lunas";

    // Resolve Bank details
    let paymentBankName = isLunas ? (existingOrder.payment_bank !== "Belum Bayar" ? existingOrder.payment_bank : "BCA") : "Belum Bayar";
    let paymentAccountNo = isLunas ? (existingOrder.payment_account !== "-" ? existingOrder.payment_account : "") : "-";
    
    if (isLunas) {
      if (kas_bank_id) {
        const kasRes = await client.query("SELECT * FROM kas_bank WHERE id = $1", [kas_bank_id]);
        if (kasRes.rows.length > 0) {
          paymentBankName = kasRes.rows[0].nama_bank || kasRes.rows[0].nama_rekening;
          paymentAccountNo = kasRes.rows[0].no_rekening || "";
        }
      } else if (existingOrder.payment_bank === "Belum Bayar" || !existingOrder.payment_bank) {
        const defKasRes = await client.query(
          "SELECT * FROM kas_bank WHERE lini = 'siap_saji' AND is_payment_default = true LIMIT 1"
        );
        if (defKasRes.rows.length > 0) {
          paymentBankName = defKasRes.rows[0].nama_bank || defKasRes.rows[0].nama_rekening;
          paymentAccountNo = defKasRes.rows[0].no_rekening || "";
        }
      }
    }

    // 4. Update Order Record with order-specific address, patokan, area, and status_payment
    await client.query(
      `UPDATE orders
       SET customer_id = $1,
           channel_id = $2,
           delivery_date = $3::date,
           shipping_fee = $4,
           discount = $5,
           discount_type = $6,
           discount_value = $7,
           grand_total = $8,
           payment_bank = $9,
           payment_account = $10,
           status_payment = $11,
           driver_id = $12,
           venue = $13,
           patokan = $14,
           area_id = $15,
           updated_at = NOW()
       WHERE id = $16`,
      [
        finalCustomerId,
        channel_id || existingOrder.channel_id,
        delivery_date || existingOrder.delivery_date,
        shipFee,
        discVal,
        discType,
        discInputVal,
        grandTotal,
        paymentBankName,
        paymentAccountNo,
        statusPaymentInput,
        body.driver_id !== undefined ? (body.driver_id ? Number(body.driver_id) : null) : existingOrder.driver_id,
        customer_address || null,
        customer_patokan || null,
        area_id ? Number(area_id) : null,
        orderId,
      ]
    );

    // 5. Replace Order Items
    await client.query("DELETE FROM order_items WHERE order_id = $1", [orderId]);
    for (const item of processedItems) {
      await client.query(
        `INSERT INTO order_items (order_id, product_id, price, quantity, subtotal, notes)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [orderId, item.product_id, item.price, item.quantity, item.subtotal, item.notes]
      );
    }

    // 6. Update Accounting Journal & Kas Mutasi if exists
    // Delete old journals for this order to replace with accurate split journals
    await client.query(
      "DELETE FROM journals WHERE ref_type = 'penjualan' AND ref_id = $1",
      [orderId]
    );

    let debitId: number | null = null;
    if (!isLunas) {
      const piutangRes = await client.query(
        "SELECT id FROM coa WHERE kode_akun IN ('1-1004', '1-0004') AND lini = 'siap_saji' LIMIT 1"
      );
      if (piutangRes.rows.length > 0) debitId = piutangRes.rows[0].id;
    } else {
      if (kas_bank_id) {
        const kbRes = await client.query("SELECT coa_id FROM kas_bank WHERE id = $1", [kas_bank_id]);
        if (kbRes.rows.length > 0 && kbRes.rows[0].coa_id) {
          debitId = Number(kbRes.rows[0].coa_id);
        }
      }
      if (!debitId) {
        let targetDebitKodes: string[] = ["1-0002", "1-1002"];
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

    if (debitId && salesCoaId) {
      let primaryJournalId: number | null = null;
      const orderDateToUse = existingOrder.order_date || delivery_date || new Date();

      // 1. Jurnal Penjualan Produk (Kredit: 4-1001 Pendapatan Penjualan SS)
      if (itemsTotal > 0) {
        const jRes = await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'penjualan', $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            orderDateToUse,
            orderId,
            existingOrder.no_struk,
            debitId,
            salesCoaId,
            itemsTotal,
            `Penjualan Siap Saji ${existingOrder.no_struk} - ${isLunas ? paymentBankName : "Belum Bayar (Piutang)"}`,
          ]
        );
        primaryJournalId = Number(jRes.rows[0].id);
      }

      // 2. Jurnal Ongkos Kirim (Kredit: 4-1002 Pendapatan Ongkir SS)
      if (shipFee > 0 && ongkirCoaId) {
        const jOngkirRes = await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'penjualan', $2, $3, $4, $5, $6, $7)
           RETURNING id`,
          [
            orderDateToUse,
            orderId,
            existingOrder.no_struk,
            debitId,
            ongkirCoaId,
            shipFee,
            `Pendapatan Ongkir SS ${existingOrder.no_struk}`,
          ]
        );
        if (!primaryJournalId) primaryJournalId = Number(jOngkirRes.rows[0].id);
      }

      // 3. Jurnal Diskon Penjualan (Debet: 4-40100 Diskon Penjualan, Kredit: Kas/Bank/Piutang)
      if (discVal > 0 && discountCoaId) {
        await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'penjualan', $2, $3, $4, $5, $6, $7)`,
          [
            orderDateToUse,
            orderId,
            existingOrder.no_struk,
            discountCoaId,
            debitId,
            discVal,
            `Diskon Penjualan SS ${existingOrder.no_struk}`,
          ]
        );
      }

      if (primaryJournalId) {
        await client.query("UPDATE orders SET journal_id = $1 WHERE id = $2", [primaryJournalId, orderId]);
      }
    }

    // Update Kas Mutasi & Adjust Saldo Kas Bank
    const oldMutasiRes = await client.query(
      "SELECT * FROM kas_mutasi WHERE ref_type = 'penjualan' AND ref_id = $1 LIMIT 1",
      [orderId]
    );

    if (isLunas) {
      let targetKasBankId = kas_bank_id ? Number(kas_bank_id) : null;
      if (!targetKasBankId) {
        if (oldMutasiRes.rows.length > 0) {
          targetKasBankId = oldMutasiRes.rows[0].kas_bank_id;
        } else {
          const defKasRes = await client.query(
            "SELECT id FROM kas_bank WHERE lini = 'siap_saji' AND is_payment_default = true LIMIT 1"
          );
          if (defKasRes.rows.length > 0) targetKasBankId = defKasRes.rows[0].id;
        }
      }

      if (oldMutasiRes.rows.length > 0) {
        const oldM = oldMutasiRes.rows[0];
        if (targetKasBankId === oldM.kas_bank_id) {
          // Same bank: adjust difference
          const diffNominal = grandTotal - Number(oldM.nominal);
          await client.query(
            `UPDATE kas_mutasi
             SET nominal = $1,
                 keterangan = $2
             WHERE id = $3`,
            [grandTotal, `Penjualan SS ${existingOrder.no_struk}`, oldM.id]
          );
          if (diffNominal !== 0) {
            await client.query(
              "UPDATE kas_bank SET saldo_kini = saldo_kini + $1, updated_at = NOW() WHERE id = $2",
              [diffNominal, oldM.kas_bank_id]
            );
          }
        } else if (targetKasBankId) {
          // Different bank: revert old bank, apply to new bank
          await client.query(
            "UPDATE kas_bank SET saldo_kini = saldo_kini - $1, updated_at = NOW() WHERE id = $2",
            [oldM.nominal, oldM.kas_bank_id]
          );
          await client.query(
            `UPDATE kas_mutasi
             SET kas_bank_id = $1,
                 nominal = $2,
                 keterangan = $3
             WHERE id = $4`,
            [targetKasBankId, grandTotal, `Penjualan SS ${existingOrder.no_struk}`, oldM.id]
          );
          await client.query(
            "UPDATE kas_bank SET saldo_kini = saldo_kini + $1, updated_at = NOW() WHERE id = $2",
            [grandTotal, targetKasBankId]
          );
        }
      } else if (targetKasBankId) {
        // Create new mutasi because previously Belum Lunas
        await client.query(
          `INSERT INTO kas_mutasi (kas_bank_id, lini, mutasi_date, jenis, nominal, ref_type, ref_id, keterangan)
           VALUES ($1, 'siap_saji', $2, 'Masuk', $3, 'penjualan', $4, $5)`,
          [targetKasBankId, delivery_date || existingOrder.delivery_date, grandTotal, orderId, `Penjualan SS ${existingOrder.no_struk}`]
        );
        await client.query(
          "UPDATE kas_bank SET saldo_kini = saldo_kini + $1, updated_at = NOW() WHERE id = $2",
          [grandTotal, targetKasBankId]
        );
      }
    } else {
      // Changed to Belum Lunas: revert and remove kas_mutasi if existed
      if (oldMutasiRes.rows.length > 0) {
        const oldM = oldMutasiRes.rows[0];
        await client.query(
          "UPDATE kas_bank SET saldo_kini = saldo_kini - $1, updated_at = NOW() WHERE id = $2",
          [oldM.nominal, oldM.kas_bank_id]
        );
        await client.query("DELETE FROM kas_mutasi WHERE id = $1", [oldM.id]);
      }
    }

    await client.query("COMMIT");

    return NextResponse.json({
      message: "Order berhasil diperbarui.",
      order_id: orderId,
      grand_total: grandTotal,
    });
  } catch (error: any) {
    await client.query("ROLLBACK");
    console.error("Gagal memperbarui order:", error);
    return NextResponse.json({ error: error.message }, { status: 500 });
  } finally {
    client.release();
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  const { id } = await params;
  const orderId = Number(id);
  if (isNaN(orderId)) {
    return NextResponse.json({ error: "ID order tidak valid" }, { status: 400 });
  }

  const session = await getServerSession(authOptions);
  const userId = (session?.user as any)?.id || null;

  const body = await req.json();
  const { action, cancel_reason } = body;

  if (action === "cancel") {
    if (!cancel_reason || cancel_reason.trim().length < 10) {
      return NextResponse.json(
        { error: "Alasan pembatalan wajib diisi minimal 10 karakter." },
        { status: 400 }
      );
    }

    const client = await pool.connect();
    try {
      await client.query("BEGIN");

      const existingRes = await client.query(
        "SELECT * FROM orders WHERE id = $1 AND lini = 'siap_saji' FOR UPDATE",
        [orderId]
      );
      if (existingRes.rows.length === 0) {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Order tidak ditemukan." }, { status: 404 });
      }

      const order = existingRes.rows[0];
      if (order.status_order === "Dibatalkan") {
        await client.query("ROLLBACK");
        return NextResponse.json({ error: "Order sudah dibatalkan sebelumnya." }, { status: 400 });
      }

      // Update Order status
      await client.query(
        `UPDATE orders
         SET status_order = 'Dibatalkan',
             cancel_reason = $1,
             cancelled_by = $2,
             cancelled_at = NOW()
         WHERE id = $3`,
        [cancel_reason.trim(), userId, orderId]
      );

      // Reverse all journals for this order
      const jRes = await client.query(
        "SELECT * FROM journals WHERE ref_type = 'penjualan' AND ref_id = $1",
        [orderId]
      );
      for (const origJ of jRes.rows) {
        await client.query(
          `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan)
           VALUES ('siap_saji', $1, 'koreksi', $2, $3, $4, $5, $6, $7)`,
          [
            origJ.journal_date,
            orderId,
            order.no_struk,
            origJ.akun_kredit,
            origJ.akun_debit,
            origJ.nominal,
            `Pembatalan Order SS ${order.no_struk}: ${cancel_reason.trim()}`,
          ]
        );
      }

      // Reverse Kas Mutasi & Saldo
      const mutasiRes = await client.query(
        "SELECT * FROM kas_mutasi WHERE ref_type = 'penjualan' AND ref_id = $1 LIMIT 1",
        [orderId]
      );
      if (mutasiRes.rows.length > 0) {
        const m = mutasiRes.rows[0];
        await client.query(
          `INSERT INTO kas_mutasi (kas_bank_id, lini, mutasi_date, jenis, nominal, ref_type, ref_id, keterangan)
           VALUES ($1, 'siap_saji', CURRENT_DATE, 'Keluar', $2, 'koreksi', $3, $4)`,
          [m.kas_bank_id, m.nominal, orderId, `Batal ${order.no_struk}`]
        );
        await client.query(
          "UPDATE kas_bank SET saldo_kini = saldo_kini - $1, updated_at = NOW() WHERE id = $2",
          [m.nominal, m.kas_bank_id]
        );
      }

      await client.query("COMMIT");
      return NextResponse.json({ message: "Order berhasil dibatalkan.", order_id: orderId });
    } catch (error: any) {
      await client.query("ROLLBACK");
      console.error("Gagal membatalkan order:", error);
      return NextResponse.json({ error: error.message }, { status: 500 });
    } finally {
      client.release();
    }
  }

  return NextResponse.json({ error: "Aksi tidak dikenali" }, { status: 400 });
}

export async function DELETE(
  req: NextRequest,
  { params }: { params: Promise<{ id: string }> }
) {
  return PATCH(req, { params });
}
