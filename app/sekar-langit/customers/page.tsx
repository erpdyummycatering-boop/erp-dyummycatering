"use client";

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/ui/Pagination";

export default function SekarLangitCustomersPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, name: "", phone: "", address: "", type: "Personal", notes: "" });

  const load = async () => {
    const res = await fetch(`/api/sekar-langit/customers?page=${page}&limit=20&search=${encodeURIComponent(search)}`);
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat pelanggan");
    setRows(json.data || []);
    setTotalPages(json.totalPages || 1);
    setTotal(json.total || 0);
  };

  useEffect(() => { load(); }, [page, search]);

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
        <h1 style={{ margin: 0, color: "#134e4a" }}>Pelanggan Sekar Langit</h1>
        <button onClick={() => { setForm({ id: 0, name: "", phone: "", address: "", type: "Personal", notes: "" }); setOpen(true); }} style={{ background: "#0f766e", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
          <Plus size={16} /> Tambah
        </button>
      </div>
      <div style={{ display: "flex", gap: 8, marginBottom: 12 }}>
        <Search size={16} />
        <input value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} placeholder="Cari nama / telepon" style={{ flex: 1, padding: 8, borderRadius: 8, border: "1px solid #d1d5db" }} />
      </div>
      <div style={{ background: "white", borderRadius: 12, overflow: "hidden", border: "1px solid #e5e7eb" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead><tr style={{ background: "#f0fdfa" }}>{["Nama", "Telepon", "Alamat", "Order", "Omzet", ""].map((h) => <th key={h} style={{ textAlign: "left", padding: 10 }}>{h}</th>)}</tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                <td style={{ padding: 10 }}>{r.name}</td>
                <td style={{ padding: 10 }}>{r.phone}</td>
                <td style={{ padding: 10 }}>{r.address}</td>
                <td style={{ padding: 10 }}>{r.total_orders}</td>
                <td style={{ padding: 10 }}>Rp {Number(r.total_omset || 0).toLocaleString("id-ID")}</td>
                <td style={{ padding: 10 }}><button onClick={() => { setForm({ id: r.id, name: r.name, phone: r.phone || "", address: r.address || "", type: r.type || "Personal", notes: r.notes || "" }); setOpen(true); }}>Ubah</button></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <Pagination accentColor="#0f766e" page={page} totalPages={totalPages} total={total} limit={20} onChange={setPage} />

      {open && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
          <div style={{ background: "white", padding: 20, borderRadius: 12, width: 420 }}>
            <h3>{form.id ? "Ubah Pelanggan" : "Pelanggan Baru"}</h3>
            {["name", "phone", "address", "notes"].map((k) => (
              <input key={k} value={(form as any)[k]} onChange={(e) => setForm({ ...form, [k]: e.target.value })} placeholder={k} style={{ width: "100%", marginBottom: 8, padding: 8, borderRadius: 8, border: "1px solid #d1d5db" }} />
            ))}
            <div style={{ display: "flex", justifyContent: "flex-end", gap: 8 }}>
              <button onClick={() => setOpen(false)}>Batal</button>
              <button onClick={save} style={{ background: "#0f766e", color: "white", border: "none", borderRadius: 8, padding: "8px 12px" }}>Simpan</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
