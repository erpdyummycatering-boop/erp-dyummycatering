"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";

export default function AccountingModeToggle() {
  const [mode, setMode] = useState<"accrual" | "deferred_liability">("accrual");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    fetch("/api/sekar-langit/settings")
      .then((r) => r.json())
      .then((json) => {
        if (json.accountingMode) setMode(json.accountingMode);
      })
      .catch(() => {});
  }, []);

  const save = async (next: "accrual" | "deferred_liability") => {
    setSaving(true);
    try {
      const res = await fetch("/api/sekar-langit/settings", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ accountingMode: next }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || "Gagal menyimpan mode");
      setMode(next);
      toast.success("Mode akuntansi DP diperbarui. Invoice baru memakai mode ini; jurnal lama tidak berubah.");
    } catch (err: any) {
      toast.error(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ background: "#f0f9ff", border: "1px solid #bae6fd", borderRadius: 12, padding: 14, marginBottom: 16 }}>
      <div style={{ fontWeight: 800, color: "#0c4a6e", marginBottom: 6 }}>Pengaturan Akuntansi DP</div>
      <p style={{ margin: "0 0 10px", fontSize: 13, color: "#4b5563" }}>
        Mode dapat diganti kapan saja. Perubahan hanya berlaku untuk invoice/pembayaran baru.
      </p>
      <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
        <button
          disabled={saving}
          onClick={() => save("accrual")}
          style={{
            borderRadius: 8,
            border: mode === "accrual" ? "2px solid #0077B6" : "1px solid #d1d5db",
            background: mode === "accrual" ? "#e0f2fe" : "white",
            padding: "8px 12px",
            cursor: "pointer",
            fontWeight: 700,
          }}
        >
          Accrual (Piutang)
        </button>
        <button
          disabled={saving}
          onClick={() => save("deferred_liability")}
          style={{
            borderRadius: 8,
            border: mode === "deferred_liability" ? "2px solid #0077B6" : "1px solid #d1d5db",
            background: mode === "deferred_liability" ? "#e0f2fe" : "white",
            padding: "8px 12px",
            cursor: "pointer",
            fontWeight: 700,
          }}
        >
          Deferred / Uang Muka
        </button>
      </div>
    </div>
  );
}
