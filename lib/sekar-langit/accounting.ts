import { SL_LINI, type SlAccountingMode } from "./constants";

type QueryClient = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }>;
};

type CoaMap = Record<string, number>;

async function loadCoa(client: QueryClient): Promise<CoaMap> {
  const res = await client.query(
    `SELECT id, kode_akun FROM coa WHERE lini = $1 AND is_active = true`,
    [SL_LINI]
  );
  const map: CoaMap = {};
  for (const row of res.rows) map[row.kode_akun] = Number(row.id);
  return map;
}

async function kasCoaId(client: QueryClient, kasBankId: number | null, coa: CoaMap) {
  if (kasBankId) {
    const res = await client.query(
      `SELECT coa_id, nama_bank, jenis FROM kas_bank WHERE id = $1 AND lini = $2`,
      [kasBankId, SL_LINI]
    );
    const row = res.rows[0];
    if (row?.coa_id) return Number(row.coa_id);
    const bank = String(row?.nama_bank || "").toLowerCase();
    if (bank.includes("bca")) return coa["1-0002"];
    if (bank.includes("mandiri")) return coa["1-0003"];
    if (row?.jenis === "Kas") return coa["1-0001"];
  }
  return coa["1-0002"] || coa["1-0001"];
}

async function insertJournal(
  client: QueryClient,
  args: {
    date: string;
    refType: string;
    refId: number;
    refNo: string;
    debit: number;
    credit: number;
    amount: number;
    note: string;
  }
) {
  if (!args.debit || !args.credit || args.amount <= 0) return null;
  const res = await client.query(
    `INSERT INTO journals (lini, journal_date, ref_type, ref_id, ref_no, akun_debit, akun_kredit, nominal, keterangan, status)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, 'posted')
     RETURNING id`,
    [SL_LINI, args.date, args.refType, args.refId, args.refNo, args.debit, args.credit, args.amount, args.note]
  );
  return Number(res.rows[0].id);
}

async function bumpKas(
  client: QueryClient,
  kasBankId: number,
  date: string,
  amount: number,
  orderId: number,
  note: string
) {
  if (!kasBankId || amount <= 0) return;
  await client.query(
    `INSERT INTO kas_mutasi (kas_bank_id, lini, mutasi_date, jenis, nominal, ref_type, ref_id, keterangan)
     VALUES ($1, $2, $3, 'Masuk', $4, 'penjualan', $5, $6)`,
    [kasBankId, SL_LINI, date, amount, orderId, note]
  );
  await client.query(
    `UPDATE kas_bank SET saldo_kini = saldo_kini + $1, updated_at = NOW() WHERE id = $2 AND lini = $3`,
    [amount, kasBankId, SL_LINI]
  );
}

export function paymentStatus(paid: number, total: number) {
  if (paid <= 0) return "Belum Lunas";
  if (paid + 0.009 >= total) return "Lunas";
  return "DP";
}

async function creditRevenue(
  client: QueryClient,
  opts: {
    date: string;
    orderId: number;
    invoiceNo: string;
    debitAccount: number;
    itemsSubtotal: number;
    shippingFee: number;
    discount: number;
  }
) {
  const coa = await loadCoa(client);
  const cateringNet = Math.max(0, opts.itemsSubtotal - opts.discount);
  let firstId: number | null = null;
  if (cateringNet > 0) {
    firstId = await insertJournal(client, {
      date: opts.date,
      refType: "penjualan",
      refId: opts.orderId,
      refNo: opts.invoiceNo,
      debit: opts.debitAccount,
      credit: coa["4-1001"],
      amount: cateringNet,
      note: `Pendapatan catering ${opts.invoiceNo}`,
    });
  }
  if (opts.shippingFee > 0) {
    const id = await insertJournal(client, {
      date: opts.date,
      refType: "penjualan",
      refId: opts.orderId,
      refNo: opts.invoiceNo,
      debit: opts.debitAccount,
      credit: coa["4-1002"],
      amount: opts.shippingFee,
      note: `Pendapatan biaya kirim ${opts.invoiceNo}`,
    });
    if (!firstId) firstId = id;
  }
  return firstId;
}

export async function postInvoiceCreated(
  client: QueryClient,
  opts: {
    orderId: number;
    invoiceNo: string;
    invoiceDate: string;
    itemsSubtotal: number;
    shippingFee: number;
    discount: number;
    paidAmount: number;
    kasBankId: number | null;
    mode: SlAccountingMode;
  }
) {
  const coa = await loadCoa(client);
  const total = Math.max(0, opts.itemsSubtotal + opts.shippingFee - opts.discount);
  const paid = Math.max(0, Math.min(opts.paidAmount, total));
  const remaining = Math.max(0, total - paid);
  const cashCoa = await kasCoaId(client, opts.kasBankId, coa);
  let firstJournalId: number | null = null;

  if (opts.mode === "accrual") {
    // Debit Kas/Bank (DP) + Debit Piutang (sisa), kredit pendapatan total.
    if (paid > 0 && cashCoa) {
      firstJournalId = await creditRevenue(client, {
        date: opts.invoiceDate,
        orderId: opts.orderId,
        invoiceNo: opts.invoiceNo,
        debitAccount: cashCoa,
        itemsSubtotal: opts.itemsSubtotal,
        shippingFee: opts.shippingFee,
        discount: opts.discount,
      });
      // Jika ada sisa, porsi kas hanya sebesar DP: balik sebagian kredit ke piutang.
      if (remaining > 0 && coa["1-1004"] && cashCoa) {
        await insertJournal(client, {
          date: opts.invoiceDate,
          refType: "penjualan",
          refId: opts.orderId,
          refNo: opts.invoiceNo,
          debit: coa["1-1004"],
          credit: cashCoa,
          amount: remaining,
          note: `Piutang invoice ${opts.invoiceNo}`,
        });
      }
      if (opts.kasBankId) {
        await bumpKas(client, opts.kasBankId, opts.invoiceDate, paid, opts.orderId, `Pembayaran ${opts.invoiceNo}`);
      }
    } else if (remaining > 0 && coa["1-1004"]) {
      firstJournalId = await creditRevenue(client, {
        date: opts.invoiceDate,
        orderId: opts.orderId,
        invoiceNo: opts.invoiceNo,
        debitAccount: coa["1-1004"],
        itemsSubtotal: opts.itemsSubtotal,
        shippingFee: opts.shippingFee,
        discount: opts.discount,
      });
    }
  } else if (paid > 0 && paid + 0.009 < total && cashCoa && coa["2-1003"]) {
    firstJournalId = await insertJournal(client, {
      date: opts.invoiceDate,
      refType: "penjualan",
      refId: opts.orderId,
      refNo: opts.invoiceNo,
      debit: cashCoa,
      credit: coa["2-1003"],
      amount: paid,
      note: `Uang muka invoice ${opts.invoiceNo}`,
    });
    if (opts.kasBankId) {
      await bumpKas(client, opts.kasBankId, opts.invoiceDate, paid, opts.orderId, `Uang muka ${opts.invoiceNo}`);
    }
  } else if (paid + 0.009 >= total && total > 0 && cashCoa) {
    firstJournalId = await creditRevenue(client, {
      date: opts.invoiceDate,
      orderId: opts.orderId,
      invoiceNo: opts.invoiceNo,
      debitAccount: cashCoa,
      itemsSubtotal: opts.itemsSubtotal,
      shippingFee: opts.shippingFee,
      discount: opts.discount,
    });
    if (opts.kasBankId) {
      await bumpKas(client, opts.kasBankId, opts.invoiceDate, paid, opts.orderId, `Pelunasan ${opts.invoiceNo}`);
    }
  }

  return { firstJournalId, paid, remaining, status: paymentStatus(paid, total), total };
}

export async function postSubsequentPayment(
  client: QueryClient,
  opts: {
    orderId: number;
    invoiceNo: string;
    paymentDate: string;
    amount: number;
    kasBankId: number;
    mode: SlAccountingMode;
    paidBefore: number;
    grandTotal: number;
    itemsSubtotal: number;
    shippingFee: number;
    discount: number;
  }
) {
  const coa = await loadCoa(client);
  const cashCoa = await kasCoaId(client, opts.kasBankId, coa);
  const paidAfter = opts.paidBefore + opts.amount;
  const willBeLunas = paidAfter + 0.009 >= opts.grandTotal;
  let journalId: number | null = null;

  if (opts.mode === "accrual") {
    journalId = await insertJournal(client, {
      date: opts.paymentDate,
      refType: "penjualan",
      refId: opts.orderId,
      refNo: opts.invoiceNo,
      debit: cashCoa,
      credit: coa["1-1004"],
      amount: opts.amount,
      note: `Pelunasan piutang ${opts.invoiceNo}`,
    });
    await bumpKas(client, opts.kasBankId, opts.paymentDate, opts.amount, opts.orderId, `Pembayaran ${opts.invoiceNo}`);
  } else if (!willBeLunas) {
    journalId = await insertJournal(client, {
      date: opts.paymentDate,
      refType: "penjualan",
      refId: opts.orderId,
      refNo: opts.invoiceNo,
      debit: cashCoa,
      credit: coa["2-1003"],
      amount: opts.amount,
      note: `Uang muka tambahan ${opts.invoiceNo}`,
    });
    await bumpKas(client, opts.kasBankId, opts.paymentDate, opts.amount, opts.orderId, `Uang muka ${opts.invoiceNo}`);
  } else {
    // Lunas: Debit Kas (pelunasan) + Debit Uang Muka (DP sebelumnya), Credit pendapatan total.
    journalId = await creditRevenue(client, {
      date: opts.paymentDate,
      orderId: opts.orderId,
      invoiceNo: opts.invoiceNo,
      debitAccount: cashCoa,
      itemsSubtotal: opts.itemsSubtotal,
      shippingFee: opts.shippingFee,
      discount: opts.discount,
    });
    if (opts.paidBefore > 0 && coa["2-1003"] && cashCoa) {
      await insertJournal(client, {
        date: opts.paymentDate,
        refType: "penjualan",
        refId: opts.orderId,
        refNo: opts.invoiceNo,
        debit: coa["2-1003"],
        credit: cashCoa,
        amount: opts.paidBefore,
        note: `Pengakuan uang muka ${opts.invoiceNo}`,
      });
    }
    await bumpKas(client, opts.kasBankId, opts.paymentDate, opts.amount, opts.orderId, `Pelunasan ${opts.invoiceNo}`);
  }

  return { journalId, paidAfter, status: paymentStatus(paidAfter, opts.grandTotal) };
}
