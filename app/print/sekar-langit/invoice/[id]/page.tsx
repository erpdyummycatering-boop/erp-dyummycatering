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
      `SELECT oi.*, p.name AS product_name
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
      <div style={{ background: "#fff", color: "#111", fontFamily: "Arial, sans-serif", padding: 32, maxWidth: 800, margin: "0 auto" }}>
        <style>{`@media print { body { background: white; } .no-print { display: none !important; } }`}</style>
        <div className="no-print" style={{ marginBottom: 16 }}>
          <PrintInvoiceButton />
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: 18 }}>
          <img src="/images/sekar-langit-logo.png" alt="Sekar Langit" style={{ height: 72, objectFit: "contain" }} />
          <div style={{ textAlign: "right" }}>
            <div style={{ fontSize: 28, fontWeight: 700 }}>Invoice</div>
            <div>Nomor : {order.invoice_no || order.no_struk}</div>
            <div>Tanggal : {fmtDate(order.order_date)}</div>
            <div>Tgl. Jatuh Tempo : {fmtDate(order.due_date)}</div>
          </div>
        </div>

        <div style={{ display: "flex", gap: 32, marginBottom: 18, fontSize: 13 }}>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Informasi Perusahaan :</div>
            <div>{settings.companyName}</div>
            <div>{settings.companyAddress}</div>
            <div>Telp: {settings.companyPhone}</div>
            <div>Email: {settings.companyEmail}</div>
          </div>
          <div style={{ flex: 1 }}>
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Tagihan Kepada :</div>
            <div>{order.customer_name}</div>
            <div>{order.venue || order.customer_address || "-"}</div>
          </div>
        </div>

        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr>
              {["Produk", "Deskripsi", "Kuantitas", "Harga", "Jumlah"].map((h) => (
                <th key={h} style={{ border: "1px solid #ccc", padding: 8, textAlign: h === "Produk" || h === "Deskripsi" ? "left" : "right", background: "#f8fafc" }}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {items.map((it: any) => (
              <tr key={it.id}>
                <td style={{ border: "1px solid #ccc", padding: 8, verticalAlign: "top" }}>{it.product_name}</td>
                <td style={{ border: "1px solid #ccc", padding: 8, whiteSpace: "pre-wrap", verticalAlign: "top" }}>{it.custom_menu || "-"}</td>
                <td style={{ border: "1px solid #ccc", padding: 8, textAlign: "right", verticalAlign: "top" }}>{it.quantity}</td>
                <td style={{ border: "1px solid #ccc", padding: 8, textAlign: "right", verticalAlign: "top" }}>{fmtRp(it.price)}</td>
                <td style={{ border: "1px solid #ccc", padding: 8, textAlign: "right", verticalAlign: "top" }}>{fmtRp(it.subtotal)}</td>
              </tr>
            ))}
            {Number(order.shipping_fee || 0) > 0 && (
              <tr>
                <td style={{ border: "1px solid #ccc", padding: 8 }}>Biaya Kirim</td>
                <td style={{ border: "1px solid #ccc", padding: 8 }} />
                <td style={{ border: "1px solid #ccc", padding: 8, textAlign: "right" }}>1</td>
                <td style={{ border: "1px solid #ccc", padding: 8, textAlign: "right" }}>{fmtRp(order.shipping_fee)}</td>
                <td style={{ border: "1px solid #ccc", padding: 8, textAlign: "right" }}>{fmtRp(order.shipping_fee)}</td>
              </tr>
            )}
          </tbody>
        </table>

        <div style={{ display: "flex", justifyContent: "space-between", marginTop: 18, fontSize: 13 }}>
          <div>
            <div style={{ fontWeight: 700 }}>Pesan</div>
            <div style={{ marginTop: 10, fontWeight: 700 }}>Pembayaran :</div>
            <div>BCA : {settings.bankBca}</div>
            <div>Mandiri : {settings.bankMandiri}</div>
            <div>A.n.{settings.companyPt}</div>
          </div>
          <div style={{ minWidth: 260 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>Subtotal</span><span>Rp {fmtRp(subtotal)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}><span>Total</span><span>Rp {fmtRp(subtotal)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between" }}><span>Pembayaran Diterima</span><span>Rp {fmtRp(paid)}</span></div>
            <div style={{ display: "flex", justifyContent: "space-between", fontWeight: 700 }}><span>Sisa Tagihan</span><span>Rp {fmtRp(sisa)}</span></div>
          </div>
        </div>

        <div style={{ marginTop: 48, textAlign: "right", fontSize: 13 }}>
          <div>Dengan Hormat,</div>
          <div style={{ height: 64 }} />
          <div style={{ fontWeight: 700 }}>{settings.signatoryName}</div>
          <div>{settings.signatoryTitle}</div>
        </div>
      </div>
    );
  } finally {
    client.release();
  }
}
