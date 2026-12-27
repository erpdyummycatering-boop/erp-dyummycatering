import { notFound } from "next/navigation";
import pool from "@/lib/db";
import { SL_LINI } from "@/lib/sekar-langit/constants";
import { getSlSettings } from "@/lib/sekar-langit/settings";
import PrintInvoiceButton from "@/components/sekar-langit/PrintInvoiceButton";

function fmtDate(value: string | Date | null) {
  if (!value) return "-";
  const d = new Date(value);
  if (Number.isNaN(d.getTime())) return String(value);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  return `${dd}/${mm}/${d.getFullYear()}`;
}

function fmtRp(n: number) {
  return Number(n || 0).toLocaleString("id-ID");
}

export default async function SekarLangitInvoicePrintPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const client = await pool.connect();
  try {
    const orderRes = await client.query(
      `SELECT o.*, c.name AS customer_name, c.phone AS customer_phone, c.address AS customer_address
       FROM orders o
       LEFT JOIN customers c ON o.customer_id = c.id
       WHERE o.id = $1 AND o.lini = $2`,
      [Number(id), SL_LINI]
    );
    if (!orderRes.rows[0]) return notFound();
    const order = orderRes.rows[0];
    const itemsRes = await client.query(
      `SELECT oi.*, p.name AS product_name, p.description AS product_description
       FROM order_items oi
       LEFT JOIN products p ON oi.product_id = p.id
       WHERE oi.order_id = $1
       ORDER BY oi.id`,
      [Number(id)]
    );
    const settings = await getSlSettings(client);
    const items = itemsRes.rows;
    const subtotal = Number(order.grand_total || 0);
    const paid = Number(order.paid_amount || 0);
    const sisa = Math.max(0, subtotal - paid);

    return (
      <div
        style={{
          background: "#fff",
          color: "#000",
          fontFamily: "Arial, Helvetica, sans-serif",
          padding: "20px 28px",
          maxWidth: 820,
          margin: "0 auto",
          fontSize: 12,
          lineHeight: 1.38,
        }}
      >
        <style>{`
          @page { size: A4; margin: 10mm; }
          @media print {
            body { background: white !important; margin: 0 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .no-print { display: none !important; }
            .keep-together { break-inside: avoid; page-break-inside: avoid; }
          }
        `}</style>
        <div className="no-print" style={{ marginBottom: 20, display: "flex", justifyContent: "flex-end" }}>
          <PrintInvoiceButton />
        </div>

        {/* Header: Logo left, Invoice meta right */}
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 28 }}>
          <img
            src="/images/sekar-langit-logo.png"
            alt="Sekar Langit Catering"
            style={{ height: 76, objectFit: "contain" }}
          />
          <div style={{ textAlign: "right", color: "#0c1e3e" }}>
            <div style={{ fontSize: 28, fontWeight: 700, marginBottom: 4, lineHeight: 1.1 }}>Invoice</div>
            <div style={{ fontWeight: 700, fontSize: 14 }}>Nomor : {order.invoice_no || order.no_struk}</div>
            <div style={{ fontSize: 13 }}>Tanggal : {fmtDate(order.order_date)}</div>
            <div style={{ fontSize: 13 }}>Tgl. Jatuh Tempo : {fmtDate(order.due_date)}</div>
          </div>
        </div>

        {/* Boxed Info Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 20, marginBottom: 24 }}>
          <div>
            <div style={{ fontSize: 12, marginBottom: 6 }}>Informasi Perusahaan :</div>
            <div
              style={{
                border: "1px solid #000",
                padding: "10px 12px",
                minHeight: 108,
                boxSizing: "border-box",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>{settings.companyName}</div>
              <div>{settings.companyAddress}</div>
              <div>Telp: {settings.companyPhone}</div>
              <div>Email: {settings.companyEmail}</div>
            </div>
          </div>
          <div>
            <div style={{ fontSize: 12, marginBottom: 6 }}>Tagihan Kepada :</div>
            <div
              style={{
                border: "1px solid #000",
                padding: "10px 12px",
                minHeight: 108,
                boxSizing: "border-box",
              }}
            >
              <div style={{ fontWeight: 700, fontSize: 14, marginBottom: 2 }}>{order.customer_name || "-"}</div>
              <div style={{ whiteSpace: "pre-line" }}>{order.venue || order.customer_address || "-"}</div>
            </div>
          </div>
        </div>

        {/* Items Table */}
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, marginBottom: 18 }}>
          <thead>
            <tr>
              <th style={{ border: "1px solid #000", padding: "7px 10px", textAlign: "left", fontWeight: 700, width: "26%" }}>Produk</th>
              <th style={{ border: "1px solid #000", padding: "7px 10px", textAlign: "left", fontWeight: 700, width: "36%" }}>Deskripsi</th>
              <th style={{ border: "1px solid #000", padding: "7px 10px", textAlign: "center", fontWeight: 700, width: "13%" }}>Kuantitas</th>
              <th style={{ border: "1px solid #000", padding: "7px 10px", textAlign: "center", fontWeight: 700, width: "12%" }}>Harga</th>
              <th style={{ border: "1px solid #000", padding: "7px 10px", textAlign: "center", fontWeight: 700, width: "13%" }}>Jumlah</th>
            </tr>
          </thead>
          <tbody>
            {items.map((it: any) => (
              <tr key={it.id}>
                <td style={{ border: "1px solid #000", padding: "8px 10px", verticalAlign: "middle" }}>
                  {it.product_name}
                </td>
                <td style={{ border: "1px solid #000", padding: "8px 10px", whiteSpace: "pre-wrap", verticalAlign: "top" }}>
                  {it.custom_menu || it.product_description || "-"}
                </td>
                <td style={{ border: "1px solid #000", padding: "8px 10px", textAlign: "center", verticalAlign: "middle" }}>
                  {it.quantity}
                </td>
                <td style={{ border: "1px solid #000", padding: "8px 10px", textAlign: "right", verticalAlign: "middle" }}>
                  {fmtRp(it.price)}
                </td>
                <td style={{ border: "1px solid #000", padding: "8px 10px", textAlign: "right", verticalAlign: "middle" }}>
                  {fmtRp(it.subtotal)}
                </td>
              </tr>
            ))}
            {Number(order.shipping_fee || 0) > 0 && (
              <tr>
                <td style={{ border: "1px solid #000", padding: "8px 10px" }}>Biaya Kirim</td>
                <td style={{ border: "1px solid #000", padding: "8px 10px" }} />
                <td style={{ border: "1px solid #000", padding: "8px 10px", textAlign: "center" }}>1</td>
                <td style={{ border: "1px solid #000", padding: "8px 10px", textAlign: "right" }}>{fmtRp(order.shipping_fee)}</td>
                <td style={{ border: "1px solid #000", padding: "8px 10px", textAlign: "right" }}>{fmtRp(order.shipping_fee)}</td>
              </tr>
            )}
          </tbody>
        </table>

        {/* Footer: Pesan/Pembayaran left, Totals right + Signature kept together */}
        <div className="keep-together">
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 24, marginTop: 10 }}>
            <div style={{ fontSize: 12 }}>
              <div style={{ fontWeight: 700, marginBottom: 6 }}>Pesan</div>
              <div style={{ marginBottom: 6 }}>Pembayaran :</div>
              <div style={{ marginBottom: 4 }}>
                BCA : <strong>{settings.bankBca}</strong>
              </div>
              <div style={{ marginBottom: 4 }}>
                Mandiri : <strong>{settings.bankMandiri}</strong>
              </div>
              <div style={{ marginTop: 6 }}>A.n.{settings.companyPt}</div>
            </div>

            <div style={{ fontSize: 12 }}>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 8px" }}>
                <span>Subtotal</span>
                <span>Rp {fmtRp(subtotal)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 8px" }}>
                <span>Total</span>
                <span>Rp {fmtRp(subtotal)}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between", padding: "3px 8px" }}>
                <span>Pembayaran Diterima</span>
                <span>Rp {fmtRp(paid)}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  padding: "4px 8px",
                  background: "#e5e7eb",
                  fontWeight: 700,
                  marginTop: 2,
                }}
              >
                <span>Sisa Tagihan</span>
                <span>Rp {fmtRp(sisa)}</span>
              </div>
            </div>
          </div>

          {/* Signature */}
          <div style={{ display: "flex", justifyContent: "flex-end", marginTop: 32 }}>
            <div style={{ textAlign: "center", width: 220, fontSize: 12 }}>
              <div>Dengan Hormat,</div>
              <div style={{ height: 56 }} />
              <div style={{ fontWeight: 700, textDecoration: "underline" }}>{settings.signatoryName}</div>
              <div>{settings.signatoryTitle}</div>
            </div>
          </div>
        </div>
      </div>
    );
  } finally {
    client.release();
  }
}
