"use client";

import { useEffect, useState } from "react";
import { Plus, Search, Printer, History } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/ui/Pagination";

export default function SekarLangitCustomersPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, name: "", phone: "", address: "", type: "Personal", notes: "" });
  const [historyCustomer, setHistoryCustomer] = useState<any>(null);
  const [historyOrders, setHistoryOrders] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const openHistory = async (customer: any) => {
    setHistoryCustomer(customer);
    setHistoryOrders([]);
    setHistoryLoading(true);
    try {
      const res = await fetch(`/api/sekar-langit/orders?search=${encodeURIComponent(customer.name || "")}&limit=100`);
      const json = await res.json();
      if (!res.ok) return toast.error(json.error || "Gagal memuat riwayat order");
      const filtered = (json.data || []).filter((o: any) => Number(o.customer_id) === Number(customer.id));
      setHistoryOrders(filtered);
    } finally {
      setHistoryLoading(false);
    }
  };

  const load = async () => {
    const res = await fetch(`/api/sekar-langit/customers?page=${page}&limit=${limit}&search=${encodeURIComponent(search)}`);
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat pelanggan");
    setRows(json.data || []);
    setTotalPages(json.totalPages || 1);
    setTotal(json.total || 0);
  };

  useEffect(() => { load(); }, [page, limit, search]);

  const save = async () => {
    const url = form.id ? `/api/sekar-langit/customers/${form.id}` : "/api/sekar-langit/customers";
    const res = await fetch(url, { method: form.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal menyimpan");
    toast.success("Pelanggan tersimpan");
    setOpen(false);
    load();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <h1 style={{ margin: 0, color: "#0c4a6e" }}>Pelanggan Sekar Langit</h1>
        <button onClick={() => { setForm({ id: 0, name: "", phone: "", address: "", type: "Personal", notes: "" }); setOpen(true); }} style={{ display: "inline-flex", alignItems: "center", gap: 6, background: "#0077B6", color: "white", border: "none", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 700, cursor: "pointer", whiteSpace: "nowrap" }}>
          <Plus size={16} /> Tambah
        </button>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Search size={16} />
        <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Cari nama / telepon" style={{ flex: 1, padding: 8, borderRadius: 8, border: "1px solid #d1d5db" }} />
      </div>
      <div style={{ background: "white", borderRadius: 12, overflow: "hidden", border: "1px solid #e5e7eb" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ background: "#f0f9ff" }}>
              {[
                { label: "No", align: "center" as const },
                { label: "Nama", align: "left" as const },
                { label: "Telepon", align: "left" as const },
                { label: "Alamat", align: "left" as const },
                { label: "Order", align: "center" as const },
                { label: "Omzet", align: "right" as const },
                { label: "Aksi", align: "center" as const },
              ].map((h) => (
                <th key={h.label} style={{ textAlign: h.align, padding: 10, whiteSpace: "nowrap" }}>{h.label}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((r, idx) => (
              <tr key={r.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                <td style={{ padding: 10, textAlign: "center", color: "#6b7280", width: 48 }}>{(page - 1) * limit + idx + 1}</td>
                <td style={{ padding: 10 }}>{r.name}</td>
                <td style={{ padding: 10 }}>{r.phone}</td>
                <td style={{ padding: 10 }}>{r.address}</td>
                <td style={{ padding: 10, textAlign: "center" }}>{r.total_orders}</td>
                <td style={{ padding: 10, textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>Rp {Number(r.total_omset || 0).toLocaleString("id-ID")}</td>
                <td style={{ padding: 10, textAlign: "center", whiteSpace: "nowrap" }}>
                  <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                    <button
                      onClick={() => openHistory(r)}
                      style={{ display: "inline-flex", alignItems: "center", gap: 4, background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: 6, padding: "6px 10px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                    >
                      <History size={13} /> Riwayat
                    </button>
                    <button
                      onClick={() => { setForm({ id: r.id, name: r.name, phone: r.phone || "", address: r.address || "", type: r.type || "Personal", notes: r.notes || "" }); setOpen(true); }}
                      style={{ background: "#f0f9ff", color: "#0077B6", border: "1px solid #bae6fd", borderRadius: 6, padding: "6px 12px", fontSize: 12, fontWeight: 600, cursor: "pointer" }}
                    >
                      Ubah
                    </button>
                  </div>
                </td>
              </tr>
            ))}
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

      {historyCustomer && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 210, padding: 16 }}>
          <div style={{ background: "white", padding: 24, borderRadius: 14, width: 820, maxWidth: "100%", maxHeight: "85vh", display: "flex", flexDirection: "column", boxShadow: "0 20px 45px rgba(15,23,42,0.22)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", borderBottom: "1px solid #e5e7eb", paddingBottom: 12, marginBottom: 14 }}>
              <div>
                <h3 style={{ margin: 0, color: "#0c4a6e", fontSize: 18 }}>Riwayat Order — {historyCustomer.name}</h3>
                <p style={{ margin: "4px 0 0", fontSize: 12, color: "#6b7280" }}>
                  {historyCustomer.phone || "-"} · {historyCustomer.address || "-"}
                </p>
              </div>
              <button onClick={() => setHistoryCustomer(null)} style={{ background: "transparent", border: "none", fontSize: 20, cursor: "pointer", color: "#6b7280", lineHeight: 1 }}>×</button>
            </div>

            <div style={{ overflowY: "auto", flex: 1, border: "1px solid #e5e7eb", borderRadius: 10 }}>
              <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
                <thead>
                  <tr style={{ background: "#f0f9ff", color: "#0c4a6e" }}>
                    <th style={{ padding: "8px 10px", textAlign: "center", width: 44 }}>No</th>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Invoice</th>
                    <th style={{ padding: "8px 10px", textAlign: "left" }}>Tanggal</th>
                    <th style={{ padding: "8px 10px", textAlign: "right" }}>Total</th>
                    <th style={{ padding: "8px 10px", textAlign: "right" }}>Diterima</th>
                    <th style={{ padding: "8px 10px", textAlign: "right" }}>Sisa</th>
                    <th style={{ padding: "8px 10px", textAlign: "center" }}>Status</th>
                    <th style={{ padding: "8px 10px", textAlign: "center", width: 80 }}>Invoice</th>
                  </tr>
                </thead>
                <tbody>
                  {historyLoading ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "#6b7280" }}>Memuat riwayat...</td>
                    </tr>
                  ) : historyOrders.length === 0 ? (
                    <tr>
                      <td colSpan={8} style={{ textAlign: "center", padding: 20, color: "#6b7280" }}>Belum ada riwayat order untuk pelanggan ini.</td>
                    </tr>
                  ) : (
                    historyOrders.map((o, idx) => {
                      const status = String(o.status_payment || "Belum Lunas");
                      const badge =
                        status === "Lunas"
                          ? { bg: "#dcfce7", color: "#166534" }
                          : status === "DP"
                          ? { bg: "#fef3c7", color: "#92400e" }
                          : { bg: "#fee2e2", color: "#991b1b" };
                      return (
                        <tr key={o.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "8px 10px", textAlign: "center", color: "#6b7280" }}>{idx + 1}</td>
                          <td style={{ padding: "8px 10px", fontWeight: 700, whiteSpace: "nowrap" }}>
                            <a href={`/api/sekar-langit/orders/${o.id}/invoice-pdf`} target="_blank" rel="noreferrer" style={{ color: "#0077B6", textDecoration: "none" }}>
                              {o.invoice_no || o.no_struk}
                            </a>
                          </td>
                          <td style={{ padding: "8px 10px", whiteSpace: "nowrap" }}>{String(o.order_date).slice(0, 10)}</td>
                          <td style={{ padding: "8px 10px", textAlign: "right", fontWeight: 600, whiteSpace: "nowrap" }}>Rp {Number(o.grand_total || 0).toLocaleString("id-ID")}</td>
                          <td style={{ padding: "8px 10px", textAlign: "right", color: "#166534", whiteSpace: "nowrap" }}>Rp {Number(o.paid_amount || 0).toLocaleString("id-ID")}</td>
                          <td style={{ padding: "8px 10px", textAlign: "right", color: Number(o.sisa_tagihan || 0) > 0 ? "#991b1b" : "#6b7280", whiteSpace: "nowrap" }}>Rp {Number(o.sisa_tagihan || 0).toLocaleString("id-ID")}</td>
                          <td style={{ padding: "8px 10px", textAlign: "center" }}>
                            <span style={{ display: "inline-block", padding: "2px 8px", borderRadius: 999, fontSize: 11, fontWeight: 700, background: badge.bg, color: badge.color }}>
                              {status}
                            </span>
                          </td>
                          <td style={{ padding: "8px 10px", textAlign: "center" }}>
                            <a
                              href={`/api/sekar-langit/orders/${o.id}/invoice-pdf`}
                              target="_blank"
                              rel="noreferrer"
                              title="Lihat / Cetak Invoice"
                              style={{ display: "inline-flex", alignItems: "center", gap: 4, color: "#0077B6", textDecoration: "none", fontWeight: 600, fontSize: 12 }}
                            >
                              <Printer size={14} /> PDF
                            </a>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
              </table>
            </div>

            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderTop: "1px solid #e5e7eb", paddingTop: 12, marginTop: 14 }}>
              <div style={{ fontSize: 13, color: "#374151" }}>
                Total Order: <strong>{historyCustomer.total_orders || historyOrders.length}</strong> · Total Omzet: <strong style={{ color: "#0c4a6e" }}>Rp {Number(historyCustomer.total_omset || 0).toLocaleString("id-ID")}</strong>
              </div>
              <button onClick={() => setHistoryCustomer(null)} style={{ background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: 8, padding: "7px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>
                Tutup
              </button>
            </div>
          </div>
        </div>
      )}

      {open && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 16 }}>
          <div style={{ background: "white", padding: 24, borderRadius: 14, width: 480, maxWidth: "100%", boxShadow: "0 20px 45px rgba(15,23,42,0.22)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e5e7eb", paddingBottom: 12, marginBottom: 16 }}>
              <h3 style={{ margin: 0, color: "#0c4a6e", fontSize: 18 }}>
                {form.id ? "Ubah Pelanggan" : "Tambah Pelanggan Baru"}
              </h3>
              <button onClick={() => setOpen(false)} style={{ background: "transparent", border: "none", fontSize: 20, cursor: "pointer", color: "#6b7280", lineHeight: 1 }}>×</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                Nama Pelanggan / Instansi *
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: PT Telkom Bandung / Ibu Rina"
                  style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Nomor Telepon / WhatsApp
                  <input
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="08xxxxxxxxxx"
                    style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>

                <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Tipe Pelanggan
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    {["Personal", "Instansi"].map((t) => (
                      <button
                        key={t}
                        type="button"
                        onClick={() => setForm({ ...form, type: t })}
                        style={{
                          padding: "7px 10px",
                          borderRadius: 8,
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                          border: form.type === t ? "1px solid #0077B6" : "1px solid #d1d5db",
                          background: form.type === t ? "#f0f9ff" : "white",
                          color: form.type === t ? "#0077B6" : "#4b5563",
                        }}
                      >
                        {t}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                Alamat Lengkap
                <textarea
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  placeholder="Alamat lengkap pengiriman / tagihan"
                  rows={2}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, resize: "vertical" }}
                />
              </label>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                Catatan
                <textarea
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder="Catatan tambahan (opsional)"
                  rows={2}
                  style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13, resize: "vertical" }}
                />
              </label>
            </div>

            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8, borderTop: "1px solid #e5e7eb", paddingTop: 14, marginTop: 18 }}>
              <button onClick={() => setOpen(false)} style={{ background: "white", color: "#374151", border: "1px solid #d1d5db", borderRadius: 8, padding: "8px 14px", fontSize: 13, fontWeight: 600, cursor: "pointer" }}>Batal</button>
              <button onClick={save} style={{ background: "#0077B6", color: "white", border: "none", borderRadius: 8, padding: "8px 16px", fontSize: 13, fontWeight: 700, cursor: "pointer" }}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
