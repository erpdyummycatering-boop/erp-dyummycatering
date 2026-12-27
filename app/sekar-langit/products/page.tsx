"use client";

import { useEffect, useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";

export default function SekarLangitProductsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, sku: "SL-", name: "", category_id: "", description: "", price: 0, status: "Aktif" });

  const load = async () => {
    const res = await fetch("/api/sekar-langit/products?limit=200");
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal memuat produk");
    setRows(json.data || []);
    setCategories(json.categories || []);
  };
  useEffect(() => { load(); }, []);

  const save = async () => {
    const url = form.id ? `/api/sekar-langit/products/${form.id}` : "/api/sekar-langit/products";
    const res = await fetch(url, { method: form.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal menyimpan");
    toast.success("Paket tersimpan");
    setOpen(false);
    load();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 16 }}>
        <h1 style={{ margin: 0, color: "#134e4a" }}>Produk Paket Sekar Langit</h1>
        <button onClick={() => { setForm({ id: 0, sku: "SL-", name: "", category_id: categories[0]?.id || "", description: "", price: 0, status: "Aktif" }); setOpen(true); }} style={{ background: "#0f766e", color: "white", border: "none", borderRadius: 8, padding: "8px 12px", fontWeight: 700, cursor: "pointer" }}>
          <Plus size={16} /> Tambah Paket
        </button>
      </div>
      <div style={{ display: "grid", gap: 12 }}>
        {rows.map((r) => (
          <div key={r.id} style={{ background: "white", border: "1px solid #e5e7eb", borderRadius: 12, padding: 14 }}>
            <div style={{ display: "flex", justifyContent: "space-between" }}>
              <div>
                <strong>{r.sku}</strong> — {r.name}
                <div style={{ color: "#6b7280", fontSize: 13 }}>{r.category_name} · Rp {Number(r.price).toLocaleString("id-ID")}/pax · {r.status}</div>
              </div>
              <button onClick={() => { setForm({ id: r.id, sku: r.sku, name: r.name, category_id: r.category_id || "", description: r.description || "", price: Number(r.price), status: r.status }); setOpen(true); }}>Ubah</button>
            </div>
            <pre style={{ whiteSpace: "pre-wrap", fontFamily: "inherit", margin: "8px 0 0", color: "#374151", fontSize: 13 }}>{r.description}</pre>
          </div>
        ))}
      </div>
      {open && (
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200 }}>
          <div style={{ background: "white", padding: 20, borderRadius: 12, width: 520 }}>
            <h3>{form.id ? "Ubah Paket" : "Paket Baru"}</h3>
            <input value={form.sku} onChange={(e) => setForm({ ...form, sku: e.target.value })} placeholder="SKU SL-" style={{ width: "100%", marginBottom: 8, padding: 8 }} />
            <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} placeholder="Nama paket" style={{ width: "100%", marginBottom: 8, padding: 8 }} />
            <select value={form.category_id} onChange={(e) => setForm({ ...form, category_id: e.target.value })} style={{ width: "100%", marginBottom: 8, padding: 8 }}>
              <option value="">Kategori</option>
              {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
            </select>
            <input type="number" value={form.price} onChange={(e) => setForm({ ...form, price: Number(e.target.value) })} placeholder="Harga / pax" style={{ width: "100%", marginBottom: 8, padding: 8 }} />
            <textarea value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} placeholder="Menu default, satu item per baris" rows={8} style={{ width: "100%", marginBottom: 8, padding: 8 }} />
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
