type QueryClient = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }>;
};

function normalizeYearMonth(year: string | number, month: string | number) {
  const yearStr = String(year).trim();
  const monthStr = String(month).trim().padStart(2, "0");
  if (!/^\d{4}$/.test(yearStr) || !/^\d{2}$/.test(monthStr)) {
    throw new Error("Tahun/bulan nomor struk tidak valid.");
  }
  return { yearStr, monthStr };
}

export function siapSajiStrukPrefix(year: string | number, month: string | number) {
  const { yearStr, monthStr } = normalizeYearMonth(year, month);
  return `SI.${yearStr}.${monthStr}.`;
}

export function formatSiapSajiNoStruk(
  year: string | number,
  month: string | number,
  seq: number
) {
  return `${siapSajiStrukPrefix(year, month)}${String(seq).padStart(5, "0")}`;
}

/**
 * Next SI.YYYY.MM.XXXXX for the given month.
 * Continues after the highest existing numeric suffix and the monthly settings
 * counter, and locks that counter row so concurrent inserts stay unique.
 */
export async function nextSiapSajiNoStruk(
  client: QueryClient,
  year: string | number,
  month: string | number
): Promise<string> {
  const { yearStr, monthStr } = normalizeYearMonth(year, month);
  const prefix = `SI.${yearStr}.${monthStr}.`;
  const likePrefix = `${prefix}%`;
  const counterKey = `ss_struk_counter_${yearStr}_${monthStr}`;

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
          WHEN split_part(no_struk, '.', 4) ~ '^[0-9]+$'
          THEN CAST(split_part(no_struk, '.', 4) AS INTEGER)
          ELSE NULL
        END
      ), 0) AS max_seq
     FROM orders
     WHERE no_struk LIKE $1`,
    [likePrefix]
  );
  const maxSeq = Number(maxRes.rows[0]?.max_seq || 0);
  const nextSeq = Math.max(
    Number.isFinite(currentCounter) ? currentCounter : 0,
    Number.isFinite(maxSeq) ? maxSeq : 0
  ) + 1;

  await client.query(
    `UPDATE settings SET value = $2, updated_at = NOW() WHERE key = $1`,
    [counterKey, String(nextSeq)]
  );

  return formatSiapSajiNoStruk(yearStr, monthStr, nextSeq);
}
