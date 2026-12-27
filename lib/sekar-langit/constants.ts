export const SL_LINI = "sekar_langit";

export const SL_SETTINGS_KEYS = {
  companyName: "sl_company_name",
  companyPt: "sl_company_pt",
  companyAddress: "sl_company_address",
  companyPhone: "sl_company_phone",
  companyEmail: "sl_company_email",
  signatoryName: "sl_signatory_name",
  signatoryTitle: "sl_signatory_title",
  invoiceCounter: "sl_invoice_counter",
  accountingMode: "sl_dp_accounting_mode",
  bankBca: "sl_bank_bca",
  bankMandiri: "sl_bank_mandiri",
} as const;

export type SlAccountingMode = "accrual" | "deferred_liability";

export const SL_DEFAULTS = {
  companyName: "Sekar Langit Catering",
  companyPt: "Sekar Langit Membahana PT",
  companyAddress: "Jl. Sindang Sari 4 No. 45, Bandung",
  companyPhone: "0811212558",
  companyEmail: "sekarlangitcatering@gmail.com",
  signatoryName: "Rindu Inayatul Chaerani",
  signatoryTitle: "Finance Dept.",
  accountingMode: "accrual" as SlAccountingMode,
  bankBca: "2833080385",
  bankMandiri: "131-0021933181",
};

export function isSlAccountingMode(value: unknown): value is SlAccountingMode {
  return value === "accrual" || value === "deferred_liability";
}
