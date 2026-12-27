# Migrasi Sekar Langit Catering

Script ini idempoten: aman dijalankan berulang di **staging** dan **production**. Tidak ada `TRUNCATE`, `DELETE`, atau reset data existing.

## Isi perubahan

1. Unique `customers.phone` menjadi unique `(lini, phone)`.
2. Unique `product_categories.name` menjadi unique `(lini, name)` (NULL `lini` dianggap `catering`).
3. Kolom baru di `orders`: `due_date`, `paid_amount`, `invoice_no`, `dp_accounting_mode`.
4. Tabel baru `order_payments`.
5. Seed COA, kas/bank BCA & Mandiri, settings, kategori, paket sample, dan pelanggan sample untuk `lini = 'sekar_langit'`.

Nomor invoice pertama setelah seed: **INV/00001** (`sl_invoice_counter = 0`).

## Cara menjalankan

Arahkan `DATABASE_URL` ke branch Neon staging (disarankan: `staging-sekar-langit`, capture dari production), lalu:

```bash
npm run migrate:sekar-langit
```

Jangan arahkan perintah ini ke production sampai uji staging selesai.

## Mode akuntansi DP

- Default: `accrual`
- Bisa diganti kapan saja di Keuangan Sekar Langit → Pengaturan Akuntansi DP
- Mode disimpan per invoice saat invoice dibuat, jadi jurnal historis tidak berubah saat mode diganti
