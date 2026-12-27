"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/ui/Pagination";

type Item = { product_id: number; quantity: number; price: number; custom_menu: string };

const rp = (n: number) => Number(n || 0).toLocaleString("id-ID");

export default function SekarLangitOrdersPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [master, setMaster] = useState<any>({ products: [], customers: [], kas_bank: [] });
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [pay, setPay] = useState({ amount: 0, kas_bank_id: "", payment_date: new Date().toISOString().slice(0, 10), notes: "" });

  const [form, setForm] = useState({
    customer_id: "",
    customer_name: "",
    customer_phone: "",
    customer_address: "",
    order_date: new Date().toISOString().slice(0, 10),
    due_date: "",
    shipping_fee: 0,
    paid_amount: 0,
    kas_bank_id: "",
    payment_notes: "",
    items: [] as Item[],
  });

  const load = async () => {
    const res = await fetch(`/api/sekar-langit/orders?page=${page}&limit=20&search=${encodeURIComponent(search)}`);
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat order");
    setRows(json.data || []);
    setTotalPages(json.totalPages || 1);
    setTotal(json.total || 0);
  };

  useEffect(() => { load(); }, [page, search]);
  useEffect(() => {
    fetch("/api/sekar-langit/master").then((r) => r.json()).then(setMaster).catch(() => {});
  }, []);

  const itemsSubtotal = useMemo(() => form.items.reduce((s, it) => s + it.quantity * it.price, 0), [form.items]);
  const grandTotal = itemsSubtotal + Number(form.shipping_fee || 0);

  const addProduct = (productId: number) => {
    const p = master.products.find((x: any) => Number(x.id) === productId);
    if (!p) return;
    setForm((f) => ({
      ...f,
      items: [...f.items, { product_id: p.id, quantity: 20, price: Number(p.price), custom_menu: p.description || "" }],
    }));
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const res = await fetch("/api/sekar-langit/orders", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          customer_id: form.customer_id || "new",
          kas_bank_id: form.kas_bank_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json.error || "Gagal membuat invoice");
      toast.success(`Invoice ${json.invoice_no} dibuat`);
      setOpen(false);
      load();
    } catch (err: any) {
      toast.error(err.message || "Gagal membuat invoice");
    } finally {
      setSaving(false);
    }
  };

  const openDetail = async (id: number) => {
    const res = await fetch(`/api/sekar-langit/orders/${id}`);
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat detail");
    setDetail(json);
  };

  const savePayment = async () => {
    const res = await fetch(`/api/sekar-langit/orders/${detail.id}/payments`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(pay),
    });
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal mencatat pembayaran");
    toast.success("Pembayaran tercatat");
    setPayOpen(false);
    openDetail(detail.id);
    load();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <h1 style={{ margin: 0, color: "#134e4a" }}>Order & Invoice Sekar Langit</h1>
        <button onClick={() => setOpen(true)} style={{ background: "#0f766e", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
          <Plus size={16} /> Invoice Baru
        </button>
      </div>
      <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Cari invoice / pelanggan" style={{ width: "100%", padding: 8, marginBottom: 12, borderRadius: 8, border: "1px solid #d1d5db" }} />
      <div style={{ background: "white", borderRadius: 12, overflow: "auto", border: "1px solid #e5e7eb" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead><tr style={{ background: "#f0fdfa" }}>{["Invoice", "Tanggal", "Pelanggan", "Total", "Diterima", "Sisa", "Status", ""].map((h) => <th key={h} style={{ textAlign: "left", padding: 10 }}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                <td style={{ padding: 10 }}>{r.invoice_no || r.no_struk}</td>
                <td style={{ padding: 10 }}>{String(r.order_date).slice(0, 10)}</td>
                <td style={{ padding: 10 }}>{r.customer_name}</td>
                <td style={{ padding: 10 }}>Rp {rp(r.grand_total)}</td>
                <td style={{ padding: 10 }}>Rp {rp(r.paid_amount)}</td>
                <td style={{ padding: 10 }}>Rp {rp(r.sisa_tagihan)}</td>
                <td style={{ padding: 10 }}>{r.status_payment}</td>
                <td style={{ padding: 10, display: "flex", gap: 8 }}>
                  <button onClick={() => openDetail(r.id)}>Detail</button>
                  <a href={`/print/sekar-langit/invoice/${r.id}`} target="_blank" rel="noreferrer"><Printer size={16} /></a>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination accentColor="#0f766e" page={page} totalPages={totalPages} total={total} limit={20} onChange={setPage} />

      {open && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", overflow: "auto", zIndex: 200, padding: 24 }}>
          <div style={{ background: "white", maxWidth: 860, margin: "20px auto", borderRadius: 12, padding: 20 }}>
            <h3 style={{ marginTop: 0 }}>Invoice Baru</h3>
            <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
              <select value={form.customer_id} onChange={(e) => {
                const c = master.customers.find((x: any) => String(x.id) === e.target.value);
                setForm({ ...form, customer_id: e.target.value, customer_name: c?.name || "", customer_phone: c?.phone || "", customer_address: c?.address || "" });
              }}>
                <option value="">Pelanggan baru / pilih</option>
                {master.customers.map((c: any) => <option key={c.id} value={c.id}>{c.name} — {c.phone}</option>)}
              </select>
              <input value={form.customer_name} onChange={(e) => setForm({ ...form, customer_name: e.target.value })} placeholder="Nama pelanggan" />
              <input value={form.customer_phone} onChange={(e) => setForm({ ...form, customer_phone: e.target.value })} placeholder="Telepon" />
              <input value={form.customer_address} onChange={(e) => setForm({ ...form, customer_address: e.target.value })} placeholder="Alamat tagihan" />
              <input type="date" value={form.order_date} onChange={(e) => setForm({ ...form, order_date: e.target.value })} />
              <input type="date" value={form.due_date} onChange={(e) => setForm({ ...form, due_date: e.target.value })} />
              <input type="number" value={form.shipping_fee} onChange={(e) => setForm({ ...form, shipping_fee: Number(e.target.value) })} placeholder="Biaya kirim" />
              <input type="number" value={form.paid_amount} onChange={(e) => setForm({ ...form, paid_amount: Number(e.target.value) })} placeholder="DP / pembayaran diterima" />
              <select value={form.kas_bank_id} onChange={(e) => setForm({ ...form, kas_bank_id: e.target.value })}>
                <option value="">Rekening penerima</option>
                {master.kas_bank.map((k: any) => <option key={k.id} value={k.id}>{k.nama_bank || k.nama_rekening} {k.no_rekening || ""}</option>)}
              </select>
            </div>
            <div style={{ marginTop: 12 }}>
              <select defaultValue="" onChange={(e) => { if (e.target.value) addProduct(Number(e.target.value)); e.target.value = ""; }}>
                <option value="">Tambah paket...</option>
                {master.products.map((p: any) => <option key={p.id} value={p.id}>{p.sku} — {p.name}</option>)}
              </select>
            </div>
            {form.items.map((it, idx) => (
              <div key={idx} style={{ border: "1px solid #e5e7eb", borderRadius: 8, padding: 8, marginTop: 8 }}>
                <div style={{ display: "flex", gap: 8 }}>
                  <input type="number" value={it.quantity} onChange={(e) => {
                    const items = [...form.items]; items[idx] = { ...it, quantity: Number(e.target.value) }; setForm({ ...form, items });
                  }} style={{ width: 80 }} />
                  <input type="number" value={it.price} onChange={(e) => {
                    const items = [...form.items]; items[idx] = { ...it, price: Number(e.target.value) }; setForm({ ...form, items });
                  }} style={{ width: 120 }} />
                  <button onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })}>Hapus</button>
                </div>
                <textarea value={it.custom_menu} onChange={(e) => {
                  const items = [...form.items]; items[idx] = { ...it, custom_menu: e.target.value }; setForm({ ...form, items });
                }} rows={5} style={{ width: "100%", marginTop: 6 }} />
              </div>
            ))}
            <p>Subtotal paket Rp {rp(itemsSubtotal)} + kirim Rp {rp(form.shipping_fee)} = <strong>Rp {rp(grandTotal)}</strong></p>
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => setOpen(false)}>Batal</button>
              <button disabled={saving} onClick={save} style={{ background: "#0f766e", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", opacity: saving ? 0.7 : 1 }}>{saving ? "Menyimpan..." : "Simpan Invoice"}</button>
            </div>
          </div>
        </div>
      )}

      {detail && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", overflow: "auto", zIndex: 200, padding: 24 }}>
          <div style={{ background: "white", maxWidth: 760, margin: "20px auto", borderRadius: 12, padding: 20 }}>
            <h3>{detail.invoice_no} — {detail.customer_name}</h3>
            <p>Total Rp {rp(detail.grand_total)} · Diterima Rp {rp(detail.paid_amount)} · Sisa Rp {rp(detail.sisa_tagihan)} · {detail.status_payment}</p>
            {(detail.items || []).map((it: any) => (
              <div key={it.id} style={{ borderBottom: "1px solid #f3f4f6", padding: "8px 0" }}>
                <strong>{it.product_name}</strong> × {it.quantity} @ {rp(it.price)}
                <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", margin: 0 }}>{it.custom_menu}</pre>
              </div>
            ))}
            <h4>Pembayaran</h4>
            {(detail.payments || []).map((p: any) => (
              <div key={p.id}>{String(p.payment_date).slice(0, 10)} — Rp {rp(p.amount)} — {p.nama_bank || p.nama_rekening} {p.notes || ""}</div>
            ))}
            <div style={{ display: "flex", gap: 8, marginTop: 12 }}>
              <a href={`/print/sekar-langit/invoice/${detail.id}`} target="_blank" rel="noreferrer">Cetak Invoice A4</a>
              {detail.status_payment !== "Lunas" && <button onClick={() => { setPay({ amount: Number(detail.sisa_tagihan), kas_bank_id: master.kas_bank[0]?.id || "", payment_date: new Date().toISOString().slice(0, 10), notes: "" }); setPayOpen(true); }}>Catat Pembayaran</button>}
              <button onClick={() => setDetail(null)}>Tutup</button>
            </div>
          </div>
        </div>
      )}

      {payOpen && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 210 }}>
          <div style={{ background: "white", padding: 20, borderRadius: 12, width: 380 }}>
            <h3>Catat Pembayaran</h3>
            <input type="date" value={pay.payment_date} onChange={(e) => setPay({ ...pay, payment_date: e.target.value })} style={{ width: "100%", marginBottom: 8 }} />
            <input type="number" value={pay.amount} onChange={(e) => setPay({ ...pay, amount: Number(e.target.value) })} style={{ width: "100%", marginBottom: 8 }} />
            <select value={pay.kas_bank_id} onChange={(e) => setPay({ ...pay, kas_bank_id: e.target.value })} style={{ width: "100%", marginBottom: 8 }}>
              {master.kas_bank.map((k: any) => <option key={k.id} value={k.id}>{k.nama_bank} {k.no_rekening}</option>)}
            </select>
            <input value={pay.notes} onChange={(e) => setPay({ ...pay, notes: e.target.value })} placeholder="Catatan" style={{ width: "100%", marginBottom: 8 }} />
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => setPayOpen(false)}>Batal</button>
              <button onClick={savePayment} style={{ background: "#0f766e", color: "white", border: "none", borderRadius: 8, padding: "8px 12px" }}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
