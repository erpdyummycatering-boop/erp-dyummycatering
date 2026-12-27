import { SL_DEFAULTS, SL_SETTINGS_KEYS, isSlAccountingMode, type SlAccountingMode } from "./constants";

type QueryClient = {
  query: (text: string, values?: unknown[]) => Promise<{ rows: any[] }>;
};

export type SlCompanySettings = {
  companyName: string;
  companyPt: string;
  companyAddress: string;
  companyPhone: string;
  companyEmail: string;
  signatoryName: string;
  signatoryTitle: string;
  accountingMode: SlAccountingMode;
  bankBca: string;
  bankMandiri: string;
};

export async function getSlSettings(client: QueryClient): Promise<SlCompanySettings> {
  const keys = Object.values(SL_SETTINGS_KEYS);
  const res = await client.query(
    `SELECT key, value FROM settings WHERE key = ANY($1::text[])`,
    [keys]
  );
  const map = new Map<string, string>(res.rows.map((r: any) => [r.key, r.value]));
  const modeRaw = map.get(SL_SETTINGS_KEYS.accountingMode);
  return {
    companyName: map.get(SL_SETTINGS_KEYS.companyName) || SL_DEFAULTS.companyName,
    companyPt: map.get(SL_SETTINGS_KEYS.companyPt) || SL_DEFAULTS.companyPt,
    companyAddress: map.get(SL_SETTINGS_KEYS.companyAddress) || SL_DEFAULTS.companyAddress,
    companyPhone: map.get(SL_SETTINGS_KEYS.companyPhone) || SL_DEFAULTS.companyPhone,
    companyEmail: map.get(SL_SETTINGS_KEYS.companyEmail) || SL_DEFAULTS.companyEmail,
    signatoryName: map.get(SL_SETTINGS_KEYS.signatoryName) || SL_DEFAULTS.signatoryName,
    signatoryTitle: map.get(SL_SETTINGS_KEYS.signatoryTitle) || SL_DEFAULTS.signatoryTitle,
    accountingMode: isSlAccountingMode(modeRaw) ? modeRaw : SL_DEFAULTS.accountingMode,
    bankBca: map.get(SL_SETTINGS_KEYS.bankBca) || SL_DEFAULTS.bankBca,
    bankMandiri: map.get(SL_SETTINGS_KEYS.bankMandiri) || SL_DEFAULTS.bankMandiri,
  };
}

export async function setSlAccountingMode(client: QueryClient, mode: SlAccountingMode) {
  await client.query(
    `INSERT INTO settings (key, value, updated_at)
     VALUES ($1, $2, NOW())
     ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = NOW()`,
    [SL_SETTINGS_KEYS.accountingMode, mode]
  );
}
