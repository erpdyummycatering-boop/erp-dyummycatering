"use client";

import React, { useEffect, useState } from "react";
import { Plus, Edit2, Trash2, Check, X } from "lucide-react";
import { toast } from "sonner";

interface CustomerSource {
  id: number;
  name: string;
  is_active: boolean;
  urutan: number;
}

export default function CustomerSourcesTab() {
  const [sources, setSources] = useState<CustomerSource[]>([]);
  const [loading, setLoading] = useState(true);
  const [newName, setNewName] = useState("");
  const [newUrutan, setNewUrutan] = useState("99");
  const [saving, setSaving] = useState(false);

  const [editingId, setEditingId] = useState<number | null>(null);
  const [editName, setEditName] = useState("");
  const [editUrutan, setEditUrutan] = useState("99");
  const [editActive, setEditActive] = useState(true);

  const fetchSources = async () => {
    setLoading(true);
    try {
      const res = await fetch("/api/siap-saji/customer-sources");
      if (res.ok) {
        const data = await res.json();
        setSources(Array.isArray(data) ? data : []);
      }
    } catch {
      toast.error("Gagal memuat sumber customer");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSources();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) {
      toast.error("Nama sumber wajib diisi");
      return;
    }
    setSaving(true);
    try {
      const res = await fetch("/api/siap-saji/customer-sources", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName.trim(), urutan: Number(newUrutan) || 99, is_active: true }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menambah sumber");
      toast.success(`Sumber "${json.name}" ditambahkan`);
      setNewName("");
      setNewUrutan("99");
      fetchSources();
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  const startEdit = (s: CustomerSource) => {
    setEditingId(s.id);
    setEditName(s.name);
    setEditUrutan(String(s.urutan ?? 99));
    setEditActive(Boolean(s.is_active));
  };

  const handleUpdate = async (id: number) => {
    if (!editName.trim()) {
      toast.error("Nama sumber wajib diisi");
      return;
    }
    try {
      const res = await fetch(`/api/siap-saji/customer-sources/${id}`, {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: editName.trim(),
          urutan: Number(editUrutan) || 99,
          is_active: editActive,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal memperbarui sumber");
      toast.success("Sumber diperbarui");
      setEditingId(null);
      fetchSources();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  const handleDelete = async (s: CustomerSource) => {
    if (!confirm(`Hapus sumber "${s.name}"?`)) return;
    try {
      const res = await fetch(`/api/siap-saji/customer-sources/${s.id}`, { method: "DELETE" });
      if (!res.ok) throw new Error("Gagal menghapus sumber");
      toast.success(`Sumber "${s.name}" dihapus`);
      fetchSources();
    } catch (err: any) {
      toast.error(err.message);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <form
        onSubmit={handleCreate}
        style={{
          display: "flex",
          gap: 10,
          alignItems: "center",
          flexWrap: "wrap",
          background: "#fff",
          padding: 16,
          borderRadius: 10,
          border: "1px solid #e5e7eb",
        }}
      >
        <input
          type="text"
          placeholder="Nama sumber baru (misal: Instagram, TikTok, WhatsApp)..."
          value={newName}
          onChange={(e) => setNewName(e.target.value)}
          style={{
            flex: 1,
            minWidth: 220,
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #d1d5db",
            fontSize: 13,
          }}
        />
        <input
          type="number"
          placeholder="Urutan"
          value={newUrutan}
          onChange={(e) => setNewUrutan(e.target.value)}
          style={{
            width: 90,
            padding: "8px 12px",
            borderRadius: 8,
            border: "1px solid #d1d5db",
            fontSize: 13,
          }}
        />
        <button
          type="submit"
          disabled={saving}
          style={{
            display: "flex",
            alignItems: "center",
            gap: 6,
            padding: "8px 16px",
            borderRadius: 8,
            border: "none",
            background: "#5005A6",
            color: "#fff",
            fontWeight: 600,
            fontSize: 13,
            cursor: "pointer",
          }}
        >
          <Plus size={16} /> Tambah Sumber
        </button>
      </form>

      <div style={{ background: "#fff", borderRadius: 10, border: "1px solid #e5e7eb", overflow: "hidden" }}>
        <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13 }}>
          <thead>
            <tr style={{ background: "#f9fafb", borderBottom: "1px solid #e5e7eb", textAlign: "left" }}>
              <th style={{ padding: "10px 14px", fontWeight: 600, color: "#4b5563" }}>Urutan</th>
              <th style={{ padding: "10px 14px", fontWeight: 600, color: "#4b5563" }}>Nama Sumber</th>
              <th style={{ padding: "10px 14px", fontWeight: 600, color: "#4b5563" }}>Status</th>
              <th style={{ padding: "10px 14px", fontWeight: 600, color: "#4b5563", textAlign: "right" }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan={4} style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>
                  Memuat data...
                </td>
              </tr>
            ) : sources.length === 0 ? (
              <tr>
                <td colSpan={4} style={{ padding: 20, textAlign: "center", color: "#6b7280" }}>
                  Belum ada sumber customer.
                </td>
              </tr>
            ) : (
              sources.map((s) => (
                <tr key={s.id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                  <td style={{ padding: "10px 14px", width: 90 }}>
                    {editingId === s.id ? (
                      <input
                        type="number"
                        value={editUrutan}
                        onChange={(e) => setEditUrutan(e.target.value)}
                        style={{ width: 64, padding: "4px 8px", borderRadius: 6, border: "1px solid #d1d5db" }}
                      />
                    ) : (
                      s.urutan
                    )}
                  </td>
                  <td style={{ padding: "10px 14px", fontWeight: 600 }}>
                    {editingId === s.id ? (
                      <input
                        type="text"
                        value={editName}
                        onChange={(e) => setEditName(e.target.value)}
                        style={{ width: "100%", padding: "4px 8px", borderRadius: 6, border: "1px solid #d1d5db" }}
                      />
                    ) : (
                      s.name
                    )}
                  </td>
                  <td style={{ padding: "10px 14px" }}>
                    {editingId === s.id ? (
                      <label style={{ display: "flex", alignItems: "center", gap: 6, cursor: "pointer" }}>
                        <input
                          type="checkbox"
                          checked={editActive}
                          onChange={(e) => setEditActive(e.target.checked)}
                        />
                        Aktif
                      </label>
                    ) : (
                      <span
                        style={{
                          padding: "2px 8px",
                          borderRadius: 999,
                          fontSize: 11,
                          fontWeight: 600,
                          background: s.is_active ? "#dcfce7" : "#f3f4f6",
                          color: s.is_active ? "#166534" : "#6b7280",
                        }}
                      >
                        {s.is_active ? "Aktif" : "Nonaktif"}
                      </span>
                    )}
                  </td>
                  <td style={{ padding: "10px 14px", textAlign: "right" }}>
                    {editingId === s.id ? (
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <button
                          onClick={() => handleUpdate(s.id)}
                          style={{ padding: "4px 8px", borderRadius: 6, border: "none", background: "#639922", color: "#fff", cursor: "pointer" }}
                          title="Simpan"
                        >
                          <Check size={14} />
                        </button>
                        <button
                          onClick={() => setEditingId(null)}
                          style={{ padding: "4px 8px", borderRadius: 6, border: "none", background: "#e5e7eb", color: "#374151", cursor: "pointer" }}
                          title="Batal"
                        >
                          <X size={14} />
                        </button>
                      </div>
                    ) : (
                      <div style={{ display: "inline-flex", gap: 6 }}>
                        <button
                          onClick={() => startEdit(s)}
                          style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #d1d5db", background: "#fff", color: "#374151", cursor: "pointer" }}
                          title="Edit"
                        >
                          <Edit2 size={14} />
                        </button>
                        <button
                          onClick={() => handleDelete(s)}
                          style={{ padding: "4px 8px", borderRadius: 6, border: "1px solid #fecaca", background: "#fef2f2", color: "#E24B4A", cursor: "pointer" }}
                          title="Hapus"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
