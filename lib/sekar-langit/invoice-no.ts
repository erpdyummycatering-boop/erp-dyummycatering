import { SL_LINI, SL_SETTINGS_KEYS } from "./constants";

type QueryClient = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }>;
};

export function formatSlInvoiceNo(seq: number) {
  return `INV/${String(seq).padStart(5, "0")}`;
}

export function parseSlInvoiceSeq(invoiceNo: string | null | undefined): number {
  if (!invoiceNo) return 0;
  const match = String(invoiceNo).trim().match(/^INV\/(\d+)$/i);
  return match ? Number(match[1]) : 0;
}

/**
 * Nomor invoice berikutnya INV/00001, INV/00002, ...
 * Mengunci counter settings (FOR UPDATE) dan menyelaraskan dengan MAX yang sudah terpakai.
 */
export async function nextSlInvoiceNo(client: QueryClient): Promise<string> {
  const counterKey = SL_SETTINGS_KEYS.invoiceCounter;

  await client.query(
    `INSERT INTO settings (key, value, updated_at)
     VALUES ($1, '0', NOW())
     ON CONFLICT (key) DO NOTHING`,
    [counterKey]
  );

  const settingRes = await client.query(
    "SELECT value FROM settings WHERE key = $1 FOR UPDATE",
    [counterKey]
  );
  const currentCounter = Number(settingRes.rows[0]?.value || 0);

  const maxRes = await client.query(
    `SELECT COALESCE(MAX(
        CASE
          WHEN COALESCE(invoice_no, no_struk) ~ '^INV/[0-9]+$'
          THEN CAST(SUBSTRING(COALESCE(invoice_no, no_struk) FROM 5) AS INTEGER)
          ELSE NULL
        END
      ), 0) AS max_seq
     FROM orders
     WHERE lini = $1
       AND (
         invoice_no LIKE 'INV/%'
         OR no_struk LIKE 'INV/%'
       )`,
    [SL_LINI]
  );

  const maxSeq = Number(maxRes.rows[0]?.max_seq || 0);
  const nextSeq =
    Math.max(
      Number.isFinite(currentCounter) ? currentCounter : 0,
      Number.isFinite(maxSeq) ? maxSeq : 0
    ) + 1;

  await client.query(
    `UPDATE settings SET value = $2, updated_at = NOW() WHERE key = $1`,
    [counterKey, String(nextSeq)]
  );

  return formatSlInvoiceNo(nextSeq);
}
