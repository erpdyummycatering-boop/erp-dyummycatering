"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Printer } from "lucide-react";
import { toast } from "sonner";
import Select from "react-select";
import { Pagination } from "@/components/ui/Pagination";

const slSelectStyles = {
  control: (base: any, state: any) => ({
    ...base,
    borderRadius: 8,
    borderColor: state.isFocused ? "#0077B6" : "#d1d5db",
    boxShadow: state.isFocused ? "0 0 0 1px #0077B6" : "none",
    minHeight: 36,
    fontSize: 13,
    backgroundColor: "white",
    "&:hover": { borderColor: "#0077B6" },
  }),
  option: (base: any, state: any) => ({
    ...base,
    fontSize: 13,
    backgroundColor: state.isSelected ? "#0077B6" : state.isFocused ? "#f0f9ff" : "white",
    color: state.isSelected ? "white" : "#111827",
  }),
  menuPortal: (base: any) => ({ ...base, zIndex: 9999 }),
};

type Item = { product_id: number; quantity: number; price: number; custom_menu: string };

const rp = (n: number) => Number(n || 0).toLocaleString("id-ID");

export default function SekarLangitOrdersPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [dateFrom, setDateFrom] = useState("");
  const [dateTo, setDateTo] = useState("");
  const [master, setMaster] = useState<any>({ products: [], customers: [], kas_bank: [] });
  const [open, setOpen] = useState(false);
  const [detail, setDetail] = useState<any>(null);
  const [payOpen, setPayOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [pay, setPay] = useState({ amount: 0, kas_bank_id: "", payment_date: new Date().toISOString().slice(0, 10), notes: "" });

  const emptyForm = () => ({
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

  const [form, setForm] = useState(emptyForm());

  const load = async () => {
    const qs = new URLSearchParams({
      page: String(page),
      limit: String(limit),
      ...(search.trim() ? { search: search.trim() } : {}),
      ...(filterStatus ? { status_payment: filterStatus } : {}),
      ...(dateFrom ? { date_from: dateFrom } : {}),
      ...(dateTo ? { date_to: dateTo } : {}),
    });
    const res = await fetch(`/api/sekar-langit/orders?${qs}`);
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat order");
    setRows(json.data || []);
    setTotalPages(json.totalPages || 1);
    setTotal(json.total || 0);
  };

  useEffect(() => { load(); }, [page, limit, search, filterStatus, dateFrom, dateTo]);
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

  const openNew = () => {
    setEditingId(null);
    setForm(emptyForm());
    setOpen(true);
  };

  const openEdit = async (id: number) => {
    const res = await fetch(`/api/sekar-langit/orders/${id}`);
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat order");
    setEditingId(Number(json.id));
    setForm({
      customer_id: json.customer_id ? String(json.customer_id) : "",
      customer_name: json.customer_name || "",
      customer_phone: json.customer_phone || "",
      customer_address: json.venue || json.customer_address || "",
      order_date: json.order_date ? String(json.order_date).slice(0, 10) : new Date().toISOString().slice(0, 10),
      due_date: json.due_date ? String(json.due_date).slice(0, 10) : "",
      shipping_fee: Number(json.shipping_fee || 0),
      paid_amount: Number(json.paid_amount || 0),
      kas_bank_id: "",
      payment_notes: "",
      items: (json.items || []).map((it: any) => ({
        product_id: Number(it.product_id),
        quantity: Number(it.quantity),
        price: Number(it.price),
        custom_menu: it.custom_menu || "",
      })),
    });
    setOpen(true);
  };

  const save = async () => {
    if (saving) return;
    setSaving(true);
    try {
      const isEdit = editingId !== null;
      const url = isEdit ? `/api/sekar-langit/orders/${editingId}` : "/api/sekar-langit/orders";
      const res = await fetch(url, {
        method: isEdit ? "PUT" : "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          ...form,
          venue: form.customer_address || null,
          due_date: form.due_date || null,
          customer_id: form.customer_id || "new",
          kas_bank_id: form.kas_bank_id || null,
        }),
      });
      const json = await res.json();
      if (!res.ok) return toast.error(json.error || "Gagal menyimpan invoice");
      toast.success(isEdit ? "Invoice berhasil diperbarui" : `Invoice ${json.invoice_no} dibuat`);
      setOpen(false);
      setEditingId(null);
      load();
    } catch (err: any) {
      toast.error(err.message || "Gagal menyimpan invoice");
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
        <h1 style={{ margin: 0, color: "#0c4a6e" }}>Order & Invoice Sekar Langit</h1>
        <button onClick={openNew} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#0077B6", color: "white", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
          <Plus size={16} /> Invoice Baru
        </button>
      </div>
      {/* Multi Advanced Filter Bar */}
      <div style={{ background: "white", border: "1px solid #e5e7eb", borderRadius: 12, padding: 14, marginBottom: 14 }}>
        <div style={{ display: "grid", gridTemplateColumns: "2fr 1.2fr 1fr 1fr auto", gap: 10, alignItems: "end" }}>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
            Cari Invoice / Pelanggan
            <input
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              placeholder="No. invoice, nama, atau telepon..."
              style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
            Status Pembayaran
            <Select
              isClearable
              instanceId="sl-filter-status"
              styles={slSelectStyles}
              menuPortalTarget={typeof document !== "undefined" ? document.body : null}
              placeholder="Semua status"
              options={[
                { value: "Lunas", label: "Lunas" },
                { value: "DP", label: "DP" },
                { value: "Belum Lunas", label: "Belum Lunas" },
              ]}
              value={filterStatus ? { value: filterStatus, label: filterStatus } : null}
              onChange={(opt: any) => { setFilterStatus(opt?.value || ""); setPage(1); }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
            Dari Tanggal
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => { setDateFrom(e.target.value); setPage(1); }}
              style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, background: "white" }}
            />
          </label>
          <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
            Sampai Tanggal
            <input
              type="date"
              value={dateTo}
              onChange={(e) => { setDateTo(e.target.value); setPage(1); }}
              style={{ padding: "7px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, background: "white" }}
            />
          </label>
          <button
            type="button"
            onClick={() => {
              setSearch("");
              setFilterStatus("");
              setDateFrom("");
              setDateTo("");
              setPage(1);
            }}
            style={{
              background: "white",
              color: "#374151",
              border: "1px solid #d1d5db",
              borderRadius: 8,
              padding: "8px 14px",
              fontSize: 13,
              fontWeight: 600,
              cursor: "pointer",
              whiteSpace: "nowrap",
            }}
          >
            Reset
          </button>
        </div>
      </div>
      <div style={{ background: "white", borderRadius: 12, overflow: "auto", border: "1px solid #e5e7eb" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ background: "#f0f9ff" }}>
              {[
                { label: "No", align: "center" as const },
                { label: "Invoice", align: "left" as const },
                { label: "Tanggal", align: "left" as const },
                { label: "Pelanggan", align: "left" as const },
                { label: "Total", align: "right" as const },
                { label: "Diterima", align: "right" as const },
                { label: "Sisa", align: "right" as const },
                { label: "Status", align: "center" as const },
                { label: "Aksi", align: "center" as const },
              ].map((h) => (
                <th key={h.label} style={{ textAlign: h.align, padding: 10, whiteSpace: "nowrap" }}>{h.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => {
              const status = String(r.status_payment || "Belum Lunas");
              const badgeStyle =
                status === "Lunas"
                  ? { bg: "#dcfce7", color: "#166534" }
                  : status === "DP"
                  ? { bg: "#fef3c7", color: "#92400e" }
                  : { bg: "#fee2e2", color: "#991b1b" };
              return (
                <tr key={r.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                  <td style={{ padding: 10, textAlign: "center", color: "#6b7280", width: 48 }}>{(page - 1) * limit + idx + 1}</td>
                  <td style={{ padding: 10, fontWeight: 700, color: "#0077B6", whiteSpace: "nowrap" }}>{r.invoice_no || r.no_struk}</td>
                  <td style={{ padding: 10, whiteSpace: "nowrap" }}>{String(r.order_date).slice(0, 10)}</td>
                  <td style={{ padding: 10 }}>{r.customer_name}</td>
                  <td style={{ padding: 10, textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>Rp {rp(r.grand_total)}</td>
                  <td style={{ padding: 10, textAlign: "right", color: "#166534", whiteSpace: "nowrap" }}>Rp {rp(r.paid_amount)}</td>
                  <td style={{ padding: 10, textAlign: "right", fontWeight: 600, color: Number(r.sisa_tagihan) > 0 ? "#991b1b" : "#6b7280", whiteSpace: "nowrap" }}>Rp {rp(r.sisa_tagihan)}</td>
                  <td style={{ padding: 10, textAlign: "center", whiteSpace: "nowrap" }}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "3px 10px",
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 700,
                        background: badgeStyle.bg,
                        color: badgeStyle.color,
                      }}
                    >
                      {status}
                    </span>
                  </td>
                  <td style={{ padding: 10, textAlign: "center", whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <button
                        onClick={() => openDetail(r.id)}
                        style={{ background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: 6, padding: "5px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                      >
                        Detail
                      </button>
                      <button
                        onClick={() => openEdit(r.id)}
                        style={{ background: "#f0f9ff", color: "#0077B6", border: "1px solid #bae6fd", borderRadius: 6, padding: "5px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                      >
                        Ubah
                      </button>
                      <a
                        href={`/api/sekar-langit/orders/${r.id}/invoice-pdf`}
                        target="_blank"
                        rel="noreferrer"
                        title="Cetak Invoice"
                        style={{ display: "inline-flex", alignItems: "center", justifyContent: "center", color: "#0077B6", padding: 4 }}
                      >
                        <Printer size={16} />
                      </a>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      <Pagination
        accentColor="#0077B6"
        page={page}
        totalPages={totalPages}
        total={total}
        limit={limit}
        onChange={setPage}
        onLimitChange={(next) => { setLimit(next); setPage(1); }}
      />

      {open && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", overflow: "auto", zIndex: 200, padding: 24 }}>
          <div style={{ background: "white", maxWidth: 920, margin: "16px auto", borderRadius: 14, padding: 24, boxShadow: "0 20px 45px rgba(15,23,42,0.22)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e5e7eb", paddingBottom: 12, marginBottom: 16 }}>
              <div>
                <h3 style={{ margin: 0, color: "#0c4a6e", fontSize: 18 }}>{editingId ? "Ubah Invoice — Sekar Langit Catering" : "Buat Invoice Baru — Sekar Langit Catering"}</h3>
                <p style={{ margin: "2px 0 0", fontSize: 12, color: "#6b7280" }}>Order paket catering (per pax) dengan biaya kirim manual (tanpa kalkulasi jarak).</p>
              </div>
              <button onClick={() => setOpen(false)} style={{ background: "transparent", border: "none", fontSize: 20, cursor: "pointer", color: "#6b7280" }}>×</button>
            </div>

            {/* Bagian 1: Pelanggan & Alamat */}
            <div style={{ background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 10, padding: 14, marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#0077B6", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 10 }}>
                1. Informasi Pelanggan & Alamat Tagihan
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Pilih Pelanggan
                  <Select
                    isClearable
                    instanceId="sl-customer-select"
                    styles={slSelectStyles}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    placeholder="+ Pelanggan baru / cari pelanggan..."
                    options={master.customers.map((c: any) => ({
                      value: String(c.id),
                      label: `${c.name}${c.phone ? ` — ${c.phone}` : ""}`,
                    }))}
                    value={
                      form.customer_id
                        ? {
                            value: String(form.customer_id),
                            label: (() => {
                              const c = master.customers.find((x: any) => String(x.id) === String(form.customer_id));
                              return c ? `${c.name}${c.phone ? ` — ${c.phone}` : ""}` : form.customer_name || "";
                            })(),
                          }
                        : null
                    }
                    onChange={(opt: any) => {
                      const val = opt?.value || "";
                      const c = master.customers.find((x: any) => String(x.id) === val);
                      setForm({
                        ...form,
                        customer_id: val,
                        customer_name: c?.name || "",
                        customer_phone: c?.phone || "",
                        customer_address: c?.address || "",
                      });
                    }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Nama Pelanggan / Instansi *
                  <input
                    value={form.customer_name}
                    onChange={(e) => setForm({ ...form, customer_name: e.target.value })}
                    placeholder="Contoh: ROSUL / PT Telkom Bandung"
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Nomor Telepon / WhatsApp
                  <input
                    value={form.customer_phone}
                    onChange={(e) => setForm({ ...form, customer_phone: e.target.value })}
                    placeholder="08xxxxxxxxxx"
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Alamat Tagihan / Lokasi Pengiriman
                  <input
                    value={form.customer_address}
                    onChange={(e) => setForm({ ...form, customer_address: e.target.value })}
                    placeholder="Alamat lengkap lokasi acara / pengiriman"
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>
              </div>
            </div>

            {/* Bagian 2: Tanggal & Pembayaran */}
            <div style={{ background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 10, padding: 14, marginBottom: 14 }}>
              <div style={{ fontSize: 12, fontWeight: 700, color: "#0077B6", textTransform: "uppercase", letterSpacing: "0.04em", marginBottom: 10 }}>
                2. Tanggal, Biaya Kirim & Pembayaran Awal
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Tanggal Invoice
                  <input
                    type="date"
                    value={form.order_date}
                    onChange={(e) => setForm({ ...form, order_date: e.target.value })}
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, background: "white" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Tanggal Jatuh Tempo
                  <input
                    type="date"
                    value={form.due_date}
                    onChange={(e) => setForm({ ...form, due_date: e.target.value })}
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, background: "white" }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Biaya Kirim Manual (Rp)
                  <input
                    type="number"
                    min={0}
                    value={form.shipping_fee}
                    onChange={(e) => setForm({ ...form, shipping_fee: Number(e.target.value) })}
                    placeholder="0"
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  DP / Pembayaran Diterima (Rp)
                  <input
                    type="number"
                    min={0}
                    value={form.paid_amount}
                    onChange={(e) => setForm({ ...form, paid_amount: Number(e.target.value) })}
                    placeholder="0"
                    style={{ padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151", gridColumn: "span 2" }}>
                  Rekening Penerima (jika ada DP / Pembayaran)
                  <Select
                    isClearable
                    instanceId="sl-kasbank-select"
                    styles={slSelectStyles}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    placeholder="-- Pilih rekening penerima --"
                    options={master.kas_bank.map((k: any) => ({
                      value: String(k.id),
                      label: `${k.nama_bank || k.nama_rekening}${k.no_rekening ? ` ${k.no_rekening}` : ""}`,
                    }))}
                    value={
                      form.kas_bank_id
                        ? {
                            value: String(form.kas_bank_id),
                            label: (() => {
                              const k = master.kas_bank.find((x: any) => String(x.id) === String(form.kas_bank_id));
                              return k ? `${k.nama_bank || k.nama_rekening}${k.no_rekening ? ` ${k.no_rekening}` : ""}` : "";
                            })(),
                          }
                        : null
                    }
                    onChange={(opt: any) => setForm({ ...form, kas_bank_id: opt?.value || "" })}
                  />
                </label>
              </div>
            </div>

            {/* Bagian 3: Item Paket Catering */}
            <div style={{ background: "#f8fafc", border: "1px solid #e5e7eb", borderRadius: 10, padding: 14, marginBottom: 16 }}>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 10, gap: 12, flexWrap: "wrap" }}>
                <div style={{ fontSize: 12, fontWeight: 700, color: "#0077B6", textTransform: "uppercase", letterSpacing: "0.04em" }}>
                  3. Item Paket Catering ({form.items.length})
                </div>
                <div style={{ minWidth: 300 }}>
                  <Select
                    instanceId="sl-product-add-select"
                    styles={slSelectStyles}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    placeholder="+ Tambah paket catering..."
                    value={null}
                    options={master.products.map((p: any) => ({
                      value: Number(p.id),
                      label: `${p.sku} — ${p.name} (Rp ${rp(p.price)}/pax)`,
                    }))}
                    onChange={(opt: any) => {
                      if (opt?.value) addProduct(Number(opt.value));
                    }}
                  />
                </div>
              </div>

              {form.items.length === 0 ? (
                <div style={{ textAlign: "center", padding: 18, color: "#6b7280", fontSize: 13, background: "white", border: "1px dashed #d1d5db", borderRadius: 8 }}>
                  Belum ada paket dipilih. Pilih paket dari dropdown di kanan atas.
                </div>
              ) : (
                form.items.map((it, idx) => (
                  <div key={idx} style={{ background: "white", border: "1px solid #e5e7eb", borderRadius: 8, padding: 12, marginTop: 8 }}>
                    <div style={{ display: "grid", gridTemplateColumns: "1fr 100px 140px 130px auto", gap: 10, alignItems: "end" }}>
                      <div>
                        <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 2 }}>Paket</div>
                        <div style={{ fontWeight: 700, fontSize: 13, color: "#111827" }}>
                          {master.products.find((p: any) => Number(p.id) === Number(it.product_id))?.name || `Paket #${it.product_id}`}
                        </div>
                      </div>
                      <label style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 11, color: "#6b7280" }}>
                        Qty (pax)
                        <input
                          type="number"
                          min={1}
                          value={it.quantity}
                          onChange={(e) => {
                            const items = [...form.items]; items[idx] = { ...it, quantity: Number(e.target.value) }; setForm({ ...form, items });
                          }}
                          style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: 13, width: "100%" }}
                        />
                      </label>
                      <label style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 11, color: "#6b7280" }}>
                        Harga / pax (Rp)
                        <input
                          type="number"
                          min={0}
                          value={it.price}
                          onChange={(e) => {
                            const items = [...form.items]; items[idx] = { ...it, price: Number(e.target.value) }; setForm({ ...form, items });
                          }}
                          style={{ padding: "6px 8px", borderRadius: 6, border: "1px solid #d1d5db", fontSize: 13, width: "100%" }}
                        />
                      </label>
                      <div style={{ textAlign: "right" }}>
                        <div style={{ fontSize: 11, color: "#6b7280", marginBottom: 2 }}>Jumlah</div>
                        <div style={{ fontWeight: 700, fontSize: 13, color: "#0c4a6e" }}>Rp {rp(it.quantity * it.price)}</div>
                      </div>
                      <button
                        onClick={() => setForm({ ...form, items: form.items.filter((_, i) => i !== idx) })}
                        style={{ background: "#fef2f2", color: "#dc2626", border: "1px solid #fecaca", borderRadius: 6, padding: "6px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                      >
                        Hapus
                      </button>
                    </div>
                    <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 11, color: "#6b7280", marginTop: 8 }}>
                      Deskripsi / Menu (tampil di invoice)
                      <textarea
                        value={it.custom_menu}
                        onChange={(e) => {
                          const items = [...form.items]; items[idx] = { ...it, custom_menu: e.target.value }; setForm({ ...form, items });
                        }}
                        rows={4}
                        style={{ width: "100%", padding: 8, borderRadius: 6, border: "1px solid #d1d5db", fontSize: 12 }}
                      />
                    </label>
                  </div>
                ))
              )}
            </div>

            {/* Ringkasan */}
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 12, borderTop: "1px solid #e5e7eb", paddingTop: 14 }}>
              <div style={{ fontSize: 13, color: "#374151" }}>
                <div>Subtotal Paket: <strong>Rp {rp(itemsSubtotal)}</strong> · Biaya Kirim: <strong>Rp {rp(form.shipping_fee)}</strong></div>
                <div style={{ fontSize: 15, color: "#0c4a6e", marginTop: 2 }}>
                  Total Invoice: <strong>Rp {rp(grandTotal)}</strong>
                  {form.paid_amount > 0 && (
                    <span style={{ color: "#6b7280", fontSize: 13 }}> · Sisa Tagihan: <strong style={{ color: "#dc2626" }}>Rp {rp(Math.max(0, grandTotal - form.paid_amount))}</strong></span>
                  )}
                </div>
              </div>
              <div style={{ display: "flex", gap: 8 }}>
                <button onClick={() => setOpen(false)} style={{ background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: 8, padding: "9px 16px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Batal</button>
                <button disabled={saving} onClick={save} style={{ background: "#0077B6", color: "white", border: "none", borderRadius: 8, padding: "9px 18px", fontSize: 13, fontWeight: 700, cursor: "pointer", opacity: saving ? 0.7 : 1 }}>{saving ? "Menyimpan..." : editingId ? "Simpan Perubahan" : "Simpan Invoice"}</button>
              </div>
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
              <a href={`/api/sekar-langit/orders/${detail.id}/invoice-pdf`} target="_blank" rel="noreferrer">Cetak Invoice A4</a>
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
              <button onClick={() => setPayOpen(false)} style={{ background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Batal</button>
              <button onClick={savePayment} style={{ background: "#0077B6", color: "white", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
