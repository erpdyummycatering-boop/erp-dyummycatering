"use client";

import { useEffect, useMemo, useState } from "react";
import { FileSpreadsheet, ChevronLeft, ChevronRight } from "lucide-react";
import * as XLSX from "xlsx";

interface PayrollRunSummary {
  payroll_id: number;
  nama_periode: string;
  tanggal_mulai: string;
  tanggal_selesai: string;
  status: string;
  total_tabungan: number;
}

interface RunDetailItem {
  payroll_id: number;
  employee_id: number;
  nama_lengkap: string;
  divisi: string;
  jabatan: string;
  nominal: number;
}

const PAGE_SIZE = 10;
const formatRp = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

export default function HrTabunganRekapPage() {
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [runDetails, setRunDetails] = useState<RunDetailItem[]>([]);
  const [selectedRunId, setSelectedRunId] = useState<number | "">("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [pageByDivisi, setPageByDivisi] = useState<Record<string, number>>({});

  useEffect(() => {
    const fetchData = async () => {
      setLoading(true);
      setError(null);
      try {
        const res = await fetch("/api/hr/tabungan");
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || "Gagal memuat rekap tabungan");
        const r: PayrollRunSummary[] = data.runs || [];
        setRuns(r);
        setRunDetails(data.runDetails || []);
        if (r.length > 0) {
          setSelectedRunId(Number(r[0].payroll_id));
        }
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : "Terjadi kesalahan");
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const currentRun = useMemo(
    () => runs.find((r) => Number(r.payroll_id) === Number(selectedRunId)) || null,
    [runs, selectedRunId]
  );

  const groupedRunDetails = useMemo(() => {
    if (!selectedRunId) return {};
    const items = runDetails.filter((d) => Number(d.payroll_id) === Number(selectedRunId));
    const groups: Record<string, { items: RunDetailItem[]; subtotal: number }> = {};
    for (const item of items) {
      const key = item.divisi || "Lainnya";
      if (!groups[key]) groups[key] = { items: [], subtotal: 0 };
      groups[key].items.push(item);
      groups[key].subtotal += Number(item.nominal || 0);
    }
    return groups;
  }, [runDetails, selectedRunId]);

  const handleRunChange = (id: number) => {
    setSelectedRunId(id);
    setPageByDivisi({});
  };

  const handleExportExcel = () => {
    const rows: Record<string, string | number>[] = [];
    Object.entries(groupedRunDetails).forEach(([divisi, group]) => {
      group.items.forEach((item, idx) => {
        rows.push({
          No: idx + 1,
          Divisi: divisi,
          Nama: item.nama_lengkap,
          Jabatan: item.jabatan,
          Nominal: Number(item.nominal),
        });
      });
      rows.push({
        No: "",
        Divisi: `JUMLAH TAB. ${divisi.toUpperCase()}`,
        Nama: "",
        Jabatan: "",
        Nominal: group.subtotal,
      });
    });

    const ws = XLSX.utils.json_to_sheet(rows);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Rekap Tabungan");
    const fileName = currentRun
      ? `Rekap_Tabungan_${currentRun.nama_periode.replace(/\s+/g, "_")}.xlsx`
      : "Rekap_Tabungan_Payroll.xlsx";
    XLSX.writeFile(wb, fileName);
  };

  return (
    <div style={{ padding: "24px", maxWidth: 1280, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>
      <div>
        <h1 style={{ fontSize: 22, fontWeight: 600, color: "#111827", margin: 0 }}>
          Rekap Tabungan Per Run Payroll
        </h1>
        <p style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>
          Rincian potongan tabungan karyawan per periode payroll yang dikelompokkan per divisi.
        </p>
      </div>

      {/* Filter & Export Bar */}
      <div
        style={{
          background: "#fff",
          borderRadius: 12,
          border: "1px solid #e5e7eb",
          padding: "16px 20px",
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: 12,
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: 12, flexWrap: "wrap" }}>
          <label style={{ fontSize: 13, fontWeight: 500, color: "#374151" }}>Periode Payroll:</label>
          <select
            value={selectedRunId}
            onChange={(e) => handleRunChange(Number(e.target.value))}
            style={{
              padding: "8px 12px",
              fontSize: 13,
              border: "1px solid #d1d5db",
              borderRadius: 8,
              background: "#fff",
              minWidth: 280,
            }}
          >
            {runs.map((r) => (
              <option key={r.payroll_id} value={r.payroll_id}>
                {r.nama_periode} ({formatRp(r.total_tabungan)})
              </option>
            ))}
          </select>
          {currentRun && (
            <span style={{ fontSize: 13, fontWeight: 600, color: "#5005A6" }}>
              Total Periode: {formatRp(currentRun.total_tabungan)}
            </span>
          )}
        </div>

        <button
          onClick={handleExportExcel}
          disabled={Object.keys(groupedRunDetails).length === 0}
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 8,
            padding: "8px 16px",
            fontSize: 13,
            fontWeight: 500,
            color: "#fff",
            background: Object.keys(groupedRunDetails).length === 0 ? "#9ca3af" : "#639922",
            border: "none",
            borderRadius: 8,
            cursor: Object.keys(groupedRunDetails).length === 0 ? "not-allowed" : "pointer",
          }}
        >
          <FileSpreadsheet size={16} /> Export Excel
        </button>
      </div>

      {error && (
        <div style={{ padding: 14, borderRadius: 8, background: "#fef2f2", border: "1px solid #fecaca", color: "#b91c1c", fontSize: 13 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: 32, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
          Memuat rekap tabungan...
        </div>
      ) : Object.keys(groupedRunDetails).length === 0 ? (
        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: 32, textAlign: "center", color: "#6b7280", fontSize: 13 }}>
          Belum ada data rekap tabungan pada periode payroll ini.
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
          {Object.entries(groupedRunDetails).map(([divisi, group]) => {
            const totalPages = Math.max(1, Math.ceil(group.items.length / PAGE_SIZE));
            const currentPage = Math.min(pageByDivisi[divisi] || 1, totalPages);
            const startIdx = (currentPage - 1) * PAGE_SIZE;
            const pageItems = group.items.slice(startIdx, startIdx + PAGE_SIZE);

            return (
              <div key={divisi} style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
                <div
                  style={{
                    padding: "12px 20px",
                    background: "#f9fafb",
                    borderBottom: "1px solid #e5e7eb",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                  }}
                >
                  <span style={{ fontWeight: 600, fontSize: 13, color: "#1f2937", textTransform: "uppercase" }}>
                    {divisi} ({group.items.length} orang)
                  </span>
                  <span style={{ fontSize: 13, fontWeight: 600, color: "#5005A6" }}>
                    Jumlah Tab. {divisi}: {formatRp(group.subtotal)}
                  </span>
                </div>

                <div style={{ overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "collapse", fontSize: 13, textAlign: "left" }}>
                    <thead>
                      <tr style={{ borderBottom: "1px solid #e5e7eb", color: "#6b7280", fontSize: 11, textTransform: "uppercase" }}>
                        <th style={{ padding: "10px 20px", width: 60 }}>No</th>
                        <th style={{ padding: "10px 20px" }}>Nama Karyawan</th>
                        <th style={{ padding: "10px 20px" }}>Jabatan</th>
                        <th style={{ padding: "10px 20px", textAlign: "right" }}>Nominal Tabungan</th>
                      </tr>
                    </thead>
                    <tbody>
                      {pageItems.map((item, idx) => (
                        <tr key={`${item.payroll_id}-${item.employee_id}-${idx}`} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "10px 20px", color: "#6b7280" }}>{startIdx + idx + 1}</td>
                          <td style={{ padding: "10px 20px", fontWeight: 500, color: "#111827" }}>{item.nama_lengkap}</td>
                          <td style={{ padding: "10px 20px", color: "#4b5563" }}>{item.jabatan}</td>
                          <td style={{ padding: "10px 20px", textAlign: "right", fontWeight: 500, color: "#111827" }}>
                            {formatRp(item.nominal)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div
                    style={{
                      padding: "10px 20px",
                      borderTop: "1px solid #e5e7eb",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontSize: 12,
                      color: "#6b7280",
                    }}
                  >
                    <span>
                      Halaman {currentPage} dari {totalPages}
                    </span>
                    <div style={{ display: "flex", gap: 6 }}>
                      <button
                        disabled={currentPage <= 1}
                        onClick={() => setPageByDivisi((p) => ({ ...p, [divisi]: currentPage - 1 }))}
                        style={{
                          padding: "4px 10px",
                          border: "1px solid #d1d5db",
                          borderRadius: 6,
                          background: "#fff",
                          cursor: currentPage <= 1 ? "not-allowed" : "pointer",
                          opacity: currentPage <= 1 ? 0.5 : 1,
                          display: "inline-flex",
                          alignItems: "center",
                        }}
                      >
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        disabled={currentPage >= totalPages}
                        onClick={() => setPageByDivisi((p) => ({ ...p, [divisi]: currentPage + 1 }))}
                        style={{
                          padding: "4px 10px",
                          border: "1px solid #d1d5db",
                          borderRadius: 6,
                          background: "#fff",
                          cursor: currentPage >= totalPages ? "not-allowed" : "pointer",
                          opacity: currentPage >= totalPages ? 0.5 : 1,
                          display: "inline-flex",
                          alignItems: "center",
                        }}
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
