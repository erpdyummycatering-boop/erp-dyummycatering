"use client";

import { useEffect, useState } from "react";
import { Plus, Search } from "lucide-react";
import { toast } from "sonner";
import { Pagination } from "@/components/ui/Pagination";
import Select from "react-select";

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

export default function SekarLangitProductsPage() {
  const [rows, setRows] = useState<any[]>([]);
  const [categories, setCategories] = useState<any[]>([]);
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ id: 0, sku: "SL-", name: "", category_id: "", description: "", price: 0, status: "Aktif" });

  const load = async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams({
        page: String(page),
        limit: String(limit),
        ...(search.trim() ? { search: search.trim() } : {}),
      });
      const res = await fetch(`/api/sekar-langit/products?${qs}`);
      const json = await res.json();
      if (!res.ok) return toast.error(json.error || "Gagal memuat produk");
      setRows(json.data || []);
      setTotal(Number(json.total || 0));
      setCategories(json.categories || []);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, [page, limit, search]);

  const totalPages = Math.max(1, Math.ceil(total / limit));

  const save = async () => {
    const url = form.id ? `/api/sekar-langit/products/${form.id}` : "/api/sekar-langit/products";
    const res = await fetch(url, { method: form.id ? "PUT" : "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(form) });
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal menyimpan");
    toast.success("Paket tersimpan");
    setOpen(false);
    load();
  };

  const remove = async (row: any) => {
    if (!window.confirm(`Hapus paket "${row.sku} - ${row.name}"?`)) return;
    const res = await fetch(`/api/sekar-langit/products/${row.id}`, { method: "DELETE" });
    const json = await res.json();
    if (!res.ok) return toast.error(json.error || "Gagal menghapus paket");
    toast.success(json.deactivated ? "Paket sudah dipakai di order, status diubah ke Nonaktif" : "Paket berhasil dihapus");
    load();
  };

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 16 }}>
        <h1 style={{ margin: 0, color: "#0c4a6e" }}>Produk Paket Sekar Langit</h1>
        <button
          onClick={() => {
            setForm({ id: 0, sku: "SL-", name: "", category_id: categories[0]?.id || "", description: "", price: 0, status: "Aktif" });
            setOpen(true);
          }}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 6,
            background: "#0077B6",
            color: "white",
            border: "none",
            borderRadius: 8,
            padding: "8px 14px",
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
            whiteSpace: "nowrap",
          }}
        >
          <Plus size={16} /> Tambah Paket
        </button>
      </div>

      <div style={{ display: "flex", alignItems: "center", gap: 8, marginBottom: 12 }}>
        <Search size={16} color="#6b7280" />
        <input
          value={search}
          onChange={(e) => {
            setSearch(e.target.value);
            setPage(1);
          }}
          placeholder="Cari SKU / nama paket..."
          style={{ flex: 1, padding: "8px 12px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 14, background: "white" }}
        />
      </div>

      <div style={{ background: "white", borderRadius: 12, overflowX: "auto", border: "1px solid #e5e7eb" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 14 }}>
          <thead>
            <tr style={{ background: "#f0f9ff", color: "#0c4a6e" }}>
              <th style={{ textAlign: "center", padding: "10px 12px", width: 52 }}>No</th>
              <th style={{ textAlign: "left", padding: "10px 12px", whiteSpace: "nowrap" }}>SKU</th>
              <th style={{ textAlign: "left", padding: "10px 12px" }}>Nama Paket</th>
              <th style={{ textAlign: "left", padding: "10px 12px", whiteSpace: "nowrap" }}>Kategori</th>
              <th style={{ textAlign: "right", padding: "10px 12px", whiteSpace: "nowrap" }}>Harga / Pax</th>
              <th style={{ textAlign: "center", padding: "10px 12px", whiteSpace: "nowrap" }}>Status</th>
              <th style={{ textAlign: "left", padding: "10px 12px" }}>Deskripsi / Menu</th>
              <th style={{ textAlign: "center", padding: "10px 12px", width: 150 }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "#6b7280" }}>
                  Memuat data...
                </td>
              </tr>
            ) : rows.length === 0 ? (
              <tr>
                <td colSpan={8} style={{ textAlign: "center", padding: 24, color: "#6b7280" }}>
                  Tidak ada produk paket ditemukan.
                </td>
              </tr>
            ) : (
              rows.map((r, idx) => (
                <tr key={r.id} style={{ borderTop: "1px solid #f3f4f6" }}>
                  <td style={{ textAlign: "center", padding: "10px 12px", color: "#6b7280" }}>
                    {(page - 1) * limit + idx + 1}
                  </td>
                  <td style={{ padding: "10px 12px", fontFamily: "monospace", fontWeight: 700, color: "#0077B6", whiteSpace: "nowrap" }}>
                    {r.sku}
                  </td>
                  <td style={{ padding: "10px 12px", fontWeight: 600, color: "#111827" }}>{r.name}</td>
                  <td style={{ padding: "10px 12px", color: "#4b5563", whiteSpace: "nowrap" }}>{r.category_name || "-"}</td>
                  <td style={{ textAlign: "right", padding: "10px 12px", fontWeight: 600, whiteSpace: "nowrap" }}>
                    Rp {Number(r.price).toLocaleString("id-ID")}
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 12px", whiteSpace: "nowrap" }}>
                    <span
                      style={{
                        display: "inline-block",
                        padding: "2px 8px",
                        borderRadius: 999,
                        fontSize: 12,
                        fontWeight: 600,
                        background: r.status === "Aktif" ? "#dcfce7" : "#f3f4f6",
                        color: r.status === "Aktif" ? "#166534" : "#6b7280",
                      }}
                    >
                      {r.status}
                    </span>
                  </td>
                  <td style={{ padding: "10px 12px", color: "#4b5563", fontSize: 12, maxWidth: 280 }}>
                    <div style={{ whiteSpace: "pre-line", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflow: "hidden" }}>
                      {r.description || "-"}
                    </div>
                  </td>
                  <td style={{ textAlign: "center", padding: "10px 12px", whiteSpace: "nowrap" }}>
                    <div style={{ display: "inline-flex", alignItems: "center", gap: 6 }}>
                      <button
                        onClick={() => {
                          setForm({
                            id: r.id,
                            sku: r.sku,
                            name: r.name,
                            category_id: r.category_id || "",
                            description: r.description || "",
                            price: Number(r.price),
                            status: r.status,
                          });
                          setOpen(true);
                        }}
                        style={{
                          background: "#f0f9ff",
                          color: "#0077B6",
                          border: "1px solid #bae6fd",
                          borderRadius: 6,
                          padding: "6px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Ubah
                      </button>
                      <button
                        onClick={() => remove(r)}
                        style={{
                          background: "#fef2f2",
                          color: "#dc2626",
                          border: "1px solid #fecaca",
                          borderRadius: 6,
                          padding: "6px 12px",
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                        }}
                      >
                        Hapus
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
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
        <div style={{ position: "fixed", inset: 0, background: "rgba(15,23,42,.55)", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 200, padding: 16 }}>
          <div style={{ background: "white", padding: 24, borderRadius: 14, width: 540, maxWidth: "100%", boxShadow: "0 20px 45px rgba(15,23,42,0.22)" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", borderBottom: "1px solid #e5e7eb", paddingBottom: 12, marginBottom: 16 }}>
              <h3 style={{ margin: 0, color: "#0c4a6e", fontSize: 18 }}>
                {form.id ? "Ubah Paket" : "Tambah Paket Baru"}
              </h3>
              <button onClick={() => setOpen(false)} style={{ background: "transparent", border: "none", fontSize: 20, cursor: "pointer", color: "#6b7280", lineHeight: 1 }}>×</button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  SKU Paket *
                  <input
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    placeholder="Contoh: SL-S6"
                    style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>

                <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Status
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 6 }}>
                    {["Aktif", "Nonaktif"].map((s) => (
                      <button
                        key={s}
                        type="button"
                        onClick={() => setForm({ ...form, status: s })}
                        style={{
                          padding: "7px 10px",
                          borderRadius: 8,
                          fontSize: 13,
                          fontWeight: 600,
                          cursor: "pointer",
                          border: form.status === s ? "1px solid #0077B6" : "1px solid #d1d5db",
                          background: form.status === s ? "#f0f9ff" : "white",
                          color: form.status === s ? "#0077B6" : "#4b5563",
                        }}
                      >
                        {s}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                Nama Paket *
                <input
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="Contoh: S6 (Paket Empal Gepuk)"
                  style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                />
              </label>

              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 12 }}>
                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Kategori
                  <Select
                    isClearable
                    instanceId="sl-product-category-select"
                    styles={slSelectStyles}
                    menuPortalTarget={typeof document !== "undefined" ? document.body : null}
                    placeholder="Pilih kategori..."
                    options={categories.map((c) => ({ value: String(c.id), label: c.name }))}
                    value={
                      form.category_id
                        ? {
                            value: String(form.category_id),
                            label: categories.find((c) => String(c.id) === String(form.category_id))?.name || "",
                          }
                        : null
                    }
                    onChange={(opt: any) => setForm({ ...form, category_id: opt?.value || "" })}
                  />
                </label>

                <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                  Harga / Pax (Rp) *
                  <input
                    type="number"
                    min={0}
                    value={form.price}
                    onChange={(e) => setForm({ ...form, price: Number(e.target.value) })}
                    placeholder="0"
                    style={{ width: "100%", padding: "8px 10px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 13 }}
                  />
                </label>
              </div>

              <label style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12, fontWeight: 600, color: "#374151" }}>
                Deskripsi / Menu Default (satu item per baris)
                <textarea
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder={"1. Nasi putih\n2. Ayam bakar\n3. Air mineral"}
                  rows={6}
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
