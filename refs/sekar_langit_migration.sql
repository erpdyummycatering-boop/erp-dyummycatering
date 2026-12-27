-- Sekar Langit Catering — migrasi + seed idempoten
-- Aman dijalankan berulang di staging maupun production.
-- Tidak ada TRUNCATE, DELETE, DROP TABLE, atau reset data existing.
-- Perubahan unique: ganti unique global menjadi unique per lini (tanpa mengubah baris data).

BEGIN;

-- ── 1. Unique per lini (customers.phone, product_categories.name) ────────────
CREATE UNIQUE INDEX IF NOT EXISTS customers_lini_phone_key
  ON public.customers (lini, phone);

DROP INDEX IF EXISTS public.customers_phone_key;

CREATE UNIQUE INDEX IF NOT EXISTS product_categories_lini_name_key
  ON public.product_categories (COALESCE(lini, 'catering'), name);

DROP INDEX IF EXISTS public.product_categories_name_key;

-- ── 2. Kolom tambahan pada orders ───────────────────────────────────────────
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS due_date date;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS paid_amount numeric(15,2) NOT NULL DEFAULT 0;
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS invoice_no varchar(50);
ALTER TABLE public.orders ADD COLUMN IF NOT EXISTS dp_accounting_mode varchar(40);

CREATE UNIQUE INDEX IF NOT EXISTS orders_invoice_no_key
  ON public.orders (invoice_no)
  WHERE invoice_no IS NOT NULL;

CREATE INDEX IF NOT EXISTS idx_orders_invoice_no
  ON public.orders (invoice_no)
  WHERE invoice_no IS NOT NULL;

-- ── 3. Tabel pembayaran cicilan / DP ────────────────────────────────────────
CREATE TABLE IF NOT EXISTS public.order_payments (
  id            bigserial PRIMARY KEY,
  order_id      bigint NOT NULL REFERENCES public.orders(id) ON DELETE CASCADE,
  lini          varchar(50) NOT NULL,
  payment_date  date NOT NULL,
  amount        numeric(15,2) NOT NULL,
  kas_bank_id   bigint REFERENCES public.kas_bank(id),
  journal_id    bigint REFERENCES public.journals(id) ON DELETE SET NULL,
  notes         text,
  created_by    varchar(255),
  created_at    timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  cancelled_at  timestamp
);

CREATE INDEX IF NOT EXISTS idx_order_payments_order
  ON public.order_payments (order_id);

CREATE INDEX IF NOT EXISTS idx_order_payments_lini_date
  ON public.order_payments (lini, payment_date);

-- ── 4. COA Sekar Langit (struktur mengikuti Siap Saji) ───────────────────────
INSERT INTO public.coa (lini, kode_akun, nama_akun, kelompok, sub_kelompok, is_active)
VALUES
  ('sekar_langit', '1-0001', 'Kas Tunai SL', 'Aset', 'Aset Lancar', true),
  ('sekar_langit', '1-0002', 'Bank BCA SL', 'Aset', 'Aset Lancar', true),
  ('sekar_langit', '1-0003', 'Bank Mandiri SL', 'Aset', 'Aset Lancar', true),
  ('sekar_langit', '1-1004', 'Piutang Usaha SL', 'Aset', 'Aset Lancar', true),
  ('sekar_langit', '2-1001', 'Utang Usaha SL', 'Liabilitas', 'Liabilitas Lancar', true),
  ('sekar_langit', '2-1002', 'Hutang Lainnya SL', 'Liabilitas', 'Liabilitas Lancar', true),
  ('sekar_langit', '2-1003', 'Uang Muka Pelanggan SL', 'Liabilitas', 'Liabilitas Lancar', true),
  ('sekar_langit', '3-1001', 'Modal Sekar Langit', 'Ekuitas', 'Modal', true),
  ('sekar_langit', '3-1002', 'Laba Ditahan SL', 'Ekuitas', 'Laba Ditahan', true),
  ('sekar_langit', '3-2001', 'Prive Owner SL', 'Ekuitas', 'Penarikan Owner', true),
  ('sekar_langit', '4-1001', 'Pendapatan Catering SL', 'Pendapatan', 'Penjualan', true),
  ('sekar_langit', '4-1002', 'Pendapatan Biaya Kirim SL', 'Pendapatan', 'Pendapatan Lain', true),
  ('sekar_langit', '4-40100', 'Diskon Penjualan SL', 'Pendapatan', 'Penjualan', true),
  ('sekar_langit', '5-1001', 'HPP Bahan Baku SL', 'Beban', 'Beban Pokok Penjualan', true),
  ('sekar_langit', '5-1002', 'HPP Kemasan SL', 'Beban', 'Beban Pokok Penjualan', true),
  ('sekar_langit', '6-1001', 'Beban Gaji SL', 'Beban', 'Beban Operasional', true),
  ('sekar_langit', '6-1002', 'Beban Listrik & Air SL', 'Beban', 'Beban Operasional', true),
  ('sekar_langit', '6-1003', 'Beban Sewa SL', 'Beban', 'Beban Operasional', true),
  ('sekar_langit', '6-1005', 'Beban Marketing SL', 'Beban', 'Beban Operasional', true),
  ('sekar_langit', '6-1006', 'Beban Perlengkapan SL', 'Beban', 'Beban Operasional', true),
  ('sekar_langit', '6-60201', 'Biaya Operasional Harian SL', 'Beban', 'Beban Operasional', true),
  ('sekar_langit', '8-8000', 'Admin Bank dan Bunga Bank SL', 'Beban', 'Beban Non-Operasional', true)
ON CONFLICT (lini, kode_akun) DO NOTHING;

-- ── 5. Kas & Bank Sekar Langit ──────────────────────────────────────────────
INSERT INTO public.kas_bank (
  lini, nama_rekening, jenis, no_rekening, nama_bank,
  saldo_awal, saldo_kini, is_active, is_payment_default, coa_id
)
SELECT
  'sekar_langit',
  'BCA Sekar Langit Membahana PT',
  'Bank',
  '2833080385',
  'BCA',
  0, 0, true, true,
  c.id
FROM public.coa c
WHERE c.lini = 'sekar_langit' AND c.kode_akun = '1-0002'
  AND NOT EXISTS (
    SELECT 1 FROM public.kas_bank kb
    WHERE kb.lini = 'sekar_langit' AND kb.no_rekening = '2833080385'
  );

INSERT INTO public.kas_bank (
  lini, nama_rekening, jenis, no_rekening, nama_bank,
  saldo_awal, saldo_kini, is_active, is_payment_default, coa_id
)
SELECT
  'sekar_langit',
  'Mandiri Sekar Langit Membahana PT',
  'Bank',
  '131-0021933181',
  'Mandiri',
  0, 0, true, false,
  c.id
FROM public.coa c
WHERE c.lini = 'sekar_langit' AND c.kode_akun = '1-0003'
  AND NOT EXISTS (
    SELECT 1 FROM public.kas_bank kb
    WHERE kb.lini = 'sekar_langit' AND kb.no_rekening = '131-0021933181'
  );

INSERT INTO public.kas_bank (
  lini, nama_rekening, jenis, no_rekening, nama_bank,
  saldo_awal, saldo_kini, is_active, is_payment_default, coa_id
)
SELECT
  'sekar_langit',
  'Kas Tunai Sekar Langit',
  'Kas',
  NULL,
  NULL,
  0, 0, true, false,
  c.id
FROM public.coa c
WHERE c.lini = 'sekar_langit' AND c.kode_akun = '1-0001'
  AND NOT EXISTS (
    SELECT 1 FROM public.kas_bank kb
    WHERE kb.lini = 'sekar_langit' AND kb.jenis = 'Kas' AND kb.nama_rekening = 'Kas Tunai Sekar Langit'
  );

-- Tautkan coa_id jika rekening sudah ada tanpa tautan
UPDATE public.kas_bank kb
SET coa_id = c.id, updated_at = NOW()
FROM public.coa c
WHERE kb.lini = 'sekar_langit'
  AND c.lini = 'sekar_langit'
  AND kb.coa_id IS NULL
  AND (
    (kb.no_rekening = '2833080385' AND c.kode_akun = '1-0002')
    OR (kb.no_rekening = '131-0021933181' AND c.kode_akun = '1-0003')
    OR (kb.jenis = 'Kas' AND c.kode_akun = '1-0001')
  );

-- ── 6. Settings default (jangan overwrite nilai yang sudah diubah user) ──────
INSERT INTO public.settings (key, value, updated_at) VALUES
  ('sl_company_name', 'Sekar Langit Catering', NOW()),
  ('sl_company_pt', 'Sekar Langit Membahana PT', NOW()),
  ('sl_company_address', 'Jl. Sindang Sari 4 No. 45, Bandung', NOW()),
  ('sl_company_phone', '0811212558', NOW()),
  ('sl_company_email', 'sekarlangitcatering@gmail.com', NOW()),
  ('sl_signatory_name', 'Rindu Inayatul Chaerani', NOW()),
  ('sl_signatory_title', 'Finance Dept.', NOW()),
  ('sl_invoice_counter', '0', NOW()),
  ('sl_dp_accounting_mode', 'accrual', NOW()),
  ('sl_bank_bca', '2833080385', NOW()),
  ('sl_bank_mandiri', '131-0021933181', NOW())
ON CONFLICT (key) DO NOTHING;

-- ── 7. Channel default ──────────────────────────────────────────────────────
INSERT INTO public.channels (name, lini, is_active, urutan)
SELECT 'Direct / WhatsApp', 'sekar_langit', true, 1
WHERE NOT EXISTS (
  SELECT 1 FROM public.channels WHERE lini = 'sekar_langit' AND name = 'Direct / WhatsApp'
);

-- ── 8. Kategori + paket sample realistis ────────────────────────────────────
INSERT INTO public.product_categories (name, description, lini, is_active)
SELECT v.name, v.description, 'sekar_langit', true
FROM (VALUES
  ('Paket Nasi Box', 'Paket nasi box per pax untuk acara'),
  ('Snack Box', 'Snack box untuk coffee break dan acara'),
  ('Prasmanan', 'Paket prasmanan catering')
) AS v(name, description)
WHERE NOT EXISTS (
  SELECT 1 FROM public.product_categories pc
  WHERE pc.lini = 'sekar_langit' AND pc.name = v.name
);

INSERT INTO public.products (sku, name, category_id, description, price, lini, status, is_half_portion)
SELECT v.sku, v.name, pc.id, v.description, v.price, 'sekar_langit', 'Aktif', false
FROM (VALUES
  ('SL-S1', 'S1 (Paket Ayam Bakar)', 'Paket Nasi Box', 28000,
   E'1. Nasi putih\n2. Ayam bakar\n3. Tumis buncis wortel\n4. Tahu tempe\n5. Sambal\n6. Lalapan\n7. Kerupuk\n8. Air mineral'),
  ('SL-S2', 'S2 (Paket Ayam Goreng)', 'Paket Nasi Box', 27000,
   E'1. Nasi putih\n2. Ayam goreng lengkuas\n3. Cah kangkung\n4. Perkedel kentang\n5. Sambal\n6. Lalapan\n7. Kerupuk\n8. Air mineral'),
  ('SL-S3', 'S3 (Paket Ikan Bakar)', 'Paket Nasi Box', 32000,
   E'1. Nasi putih\n2. Ikan bakar\n3. Plecing kangkung\n4. Tahu goreng\n5. Sambal matah\n6. Lalapan\n7. Kerupuk\n8. Air mineral'),
  ('SL-S4', 'S4 (Paket Rendang Sapi)', 'Paket Nasi Box', 35000,
   E'1. Nasi putih\n2. Rendang sapi\n3. Soun cabe hijau\n4. Daun singkong teri\n5. Perkedel kentang\n6. Sambal\n7. Lalapan\n8. Peyek\n9. Air mineral'),
  ('SL-S5', 'S5 (Paket Daging Lada Hitam)', 'Paket Nasi Box', 38000,
   E'1. Nasi putih\n2. Daging sapi lada hitam\n3. Capcay kuah\n4. Tahu cabe garam\n5. Sambal\n6. Lalapan\n7. Buah potong\n8. Air mineral'),
  ('SL-SB1', 'Snack Box A (Asin)', 'Snack Box', 15000,
   E'1. Lemper ayam\n2. Risoles mayo\n3. Pastel sayur\n4. Air mineral'),
  ('SL-SB2', 'Snack Box B (Manis)', 'Snack Box', 18000,
   E'1. Brownies\n2. Pie buah\n3. Kue lapis\n4. Air mineral'),
  ('SL-PR1', 'Prasmanan Standar', 'Prasmanan', 55000,
   E'1. Nasi putih\n2. Ayam bakar\n3. Ikan goreng\n4. Capcay\n5. Tahu tempe\n6. Sambal\n7. Kerupuk\n8. Buah\n9. Air mineral\n10. Puding'),
  ('SL-PR2', 'Prasmanan Premium', 'Prasmanan', 75000,
   E'1. Nasi putih\n2. Rendang sapi\n3. Ayam bakar madu\n4. Ikan bakar\n5. Udang saus tiram\n6. Capcay\n7. Sambal\n8. Kerupuk\n9. Buah\n10. Dessert\n11. Air mineral'),
  ('SL-CB1', 'Coffee Break', 'Snack Box', 25000,
   E'1. Kopi / teh\n2. Snack asin 2 jenis\n3. Snack manis 2 jenis\n4. Air mineral')
) AS v(sku, name, category_name, price, description)
JOIN public.product_categories pc
  ON pc.lini = 'sekar_langit' AND pc.name = v.category_name
WHERE NOT EXISTS (
  SELECT 1 FROM public.products p WHERE p.sku = v.sku
);

-- Sample pelanggan untuk uji staging (idempoten per lini+phone)
INSERT INTO public.customers (name, phone, type, address, notes, lini, status)
SELECT v.name, v.phone, v.type, v.address, v.notes, 'sekar_langit', 'Aktif'
FROM (VALUES
  ('ROSUL', '081234500364', 'Instansi', 'Area parkir masjid Al-Jabbar, Cimenerang, Kec. Gedebage, Kota Bandung, Jawa Barat 40295', 'Sample invoice INV/00364'),
  ('Yayasan Al-Jabbar Event', '081298760001', 'Instansi', 'Masjid Al-Jabbar, Gedebage, Bandung', 'Pelanggan sample Sekar Langit'),
  ('Ibu Rina Kartika', '081322110045', 'Personal', 'Jl. Buah Batu No. 120, Bandung', 'Pelanggan sample Sekar Langit')
) AS v(name, phone, type, address, notes)
WHERE NOT EXISTS (
  SELECT 1 FROM public.customers c
  WHERE c.lini = 'sekar_langit' AND c.phone = v.phone
);

COMMIT;
