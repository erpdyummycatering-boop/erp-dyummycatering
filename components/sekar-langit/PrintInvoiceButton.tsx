"use client";

export default function PrintInvoiceButton() {
  return (
    <button
      type="button"
      onClick={() => window.print()}
      style={{
        background: "#0f766e",
        color: "white",
        border: "none",
        borderRadius: 8,
        padding: "8px 14px",
        fontWeight: 700,
        cursor: "pointer",
      }}
    >
      Cetak / Simpan PDF
    </button>
  );
}
