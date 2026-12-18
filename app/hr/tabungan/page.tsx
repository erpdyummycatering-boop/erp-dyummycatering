"use client";

import { useEffect, useMemo, useState } from "react";
import {
  Wallet,
  ArrowDownCircle,
  ArrowUpCircle,
  Search,
  History,
  Banknote,
  ChevronLeft,
  ChevronRight,
  X,
} from "lucide-react";

interface EmployeeTabungan {
  employee_id: number;
  kode_karyawan: string | null;
  nama_lengkap: string;
  divisi: string;
  jabatan: string;
  status_karyawan: string;
  total_setoran: number;
  total_penarikan: number;
  saldo: number;
}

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

interface MutasiItem {
  jenis: "SETORAN" | "PENARIKAN";
  tanggal: string;
  nominal: number;
  kategori: string;
  keterangan: string;
}

const formatRp = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

export default function HrTabunganPage() {
  const [employees, setEmployees] = useState<EmployeeTabungan[]>([]);
  const [runs, setRuns] = useState<PayrollRunSummary[]>([]);
  const [runDetails, setRunDetails] = useState<RunDetailItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const PAGE_SIZE = 10;

  // Modal Mutasi
  const [mutasiEmp, setMutasiEmp] = useState<EmployeeTabungan | null>(null);
  const [mutasiList, setMutasiList] = useState<MutasiItem[]>([]);
  const [loadingMutasi, setLoadingMutasi] = useState(false);

  // Modal Penarikan
  const [tarikEmp, setTarikEmp] = useState<EmployeeTabungan | null>(null);
  const [tarikTanggal, setTarikTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [tarikKategori, setTarikKategori] = useState<"LEBARAN" | "RESIGN" | "LAINNYA">("LEBARAN");
  const [tarikNominal, setTarikNominal] = useState("");
  const [tarikKeterangan, setTarikKeterangan] = useState("");
  const [submittingTarik, setSubmittingTarik] = useState(false);
  const [tarikError, setTarikError] = useState<string | null>(null);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch("/api/hr/tabungan");
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal memuat data tabungan");
      setEmployees(data.employees || []);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const summary = useMemo(() => {
    return employees.reduce(
      (acc, e) => {
        acc.setoran += Number(e.total_setoran || 0);
        acc.penarikan += Number(e.total_penarikan || 0);
        acc.saldo += Number(e.saldo || 0);
        return acc;
      },
      { setoran: 0, penarikan: 0, saldo: 0 }
    );
  }, [employees]);

  const filteredEmployees = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return employees;
    return employees.filter(
      (e) =>
        e.nama_lengkap.toLowerCase().includes(q) ||
        e.divisi.toLowerCase().includes(q) ||
        (e.kode_karyawan || "").toLowerCase().includes(q)
    );
  }, [employees, search]);

  const totalPages = Math.max(1, Math.ceil(filteredEmployees.length / PAGE_SIZE));
  const currentPage = Math.min(page, totalPages);
  const paginatedEmployees = useMemo(() => {
    const start = (currentPage - 1) * PAGE_SIZE;
    return filteredEmployees.slice(start, start + PAGE_SIZE);
  }, [filteredEmployees, currentPage]);

  const openMutasiModal = async (emp: EmployeeTabungan) => {
    setMutasiEmp(emp);
    setMutasiList([]);
    setLoadingMutasi(true);
    try {
      const res = await fetch(`/api/hr/tabungan/${emp.employee_id}`);
      const data = await res.json();
      if (res.ok) {
        setMutasiList(data.mutasi || []);
      }
    } finally {
      setLoadingMutasi(false);
    }
  };

  const openTarikModal = (emp: EmployeeTabungan) => {
    setTarikEmp(emp);
    setTarikTanggal(new Date().toISOString().slice(0, 10));
    setTarikKategori("LEBARAN");
    setTarikNominal(String(emp.saldo || 0));
    setTarikKeterangan("");
    setTarikError(null);
  };

  const handleSubmitTarik = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tarikEmp) return;
    setSubmittingTarik(true);
    setTarikError(null);
    try {
      const res = await fetch("/api/hr/tabungan", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          employee_id: tarikEmp.employee_id,
          tanggal: tarikTanggal,
          kategori: tarikKategori,
          nominal: Number(tarikNominal),
          keterangan: tarikKeterangan,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Gagal menyimpan penarikan");
      setTarikEmp(null);
      await fetchData();
    } catch (err: unknown) {
      setTarikError(err instanceof Error ? err.message : "Gagal menyimpan penarikan");
    } finally {
      setSubmittingTarik(false);
    }
  };

  return (
    <>
      <div style={{ padding: "24px", maxWidth: 1280, margin: "0 auto", display: "flex", flexDirection: "column", gap: 20 }}>
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold text-gray-900">Tabungan Karyawan</h1>
            <p className="text-sm text-gray-500 mt-1">
              Akumulasi potongan tabungan dari payroll mingguan dan pencatatan penarikan (Lebaran / Resign).
            </p>
          </div>
        </div>

        {/* Summary Cards */}
        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 16 }}>
          <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: "18px 20px", display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ padding: 12, borderRadius: 10, background: "rgba(80, 5, 166, 0.08)", color: "#5005A6", display: "flex" }}>
              <Wallet size={22} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 2 }}>Total Saldo Tabungan Aktif</div>
              <div style={{ fontSize: 20, fontWeight: 600, color: "#111827" }}>{formatRp(summary.saldo)}</div>
            </div>
          </div>

          <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: "18px 20px", display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ padding: 12, borderRadius: 10, background: "rgba(99, 153, 34, 0.1)", color: "#639922", display: "flex" }}>
              <ArrowDownCircle size={22} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 2 }}>Total Setoran (Dari Payroll)</div>
              <div style={{ fontSize: 20, fontWeight: 600, color: "#111827" }}>{formatRp(summary.setoran)}</div>
            </div>
          </div>

          <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", padding: "18px 20px", display: "flex", alignItems: "center", gap: 16 }}>
            <div style={{ padding: 12, borderRadius: 10, background: "rgba(186, 117, 23, 0.1)", color: "#BA7517", display: "flex" }}>
              <ArrowUpCircle size={22} />
            </div>
            <div>
              <div style={{ fontSize: 12, color: "#6b7280", marginBottom: 2 }}>Total Penarikan</div>
              <div style={{ fontSize: 20, fontWeight: 600, color: "#111827" }}>{formatRp(summary.penarikan)}</div>
            </div>
          </div>
        </div>

        {error && (
          <div className="p-4 rounded-lg bg-red-50 border border-red-200 text-sm text-red-700">
            {error}
          </div>
        )}

        <div style={{ background: "#fff", borderRadius: 12, border: "1px solid #e5e7eb", overflow: "hidden" }}>
            <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e7eb", display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 12 }}>
              <div style={{ position: "relative", width: 300, maxWidth: "100%" }}>
                <Search size={16} style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)", color: "#9ca3af", pointerEvents: "none" }} />
                <input
                  type="text"
                  placeholder="Cari nama atau divisi..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  style={{ width: "100%", padding: "8px 12px 8px 36px", fontSize: 13, border: "1px solid #d1d5db", borderRadius: 8, outline: "none" }}
                />
              </div>
              <div style={{ fontSize: 12, color: "#6b7280" }}>
                Menampilkan {filteredEmployees.length} karyawan dengan riwayat tabungan
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-gray-50 text-gray-600 text-xs uppercase border-b border-gray-200">
                  <tr>
                    <th className="px-4 py-3">Karyawan</th>
                    <th className="px-4 py-3">Divisi</th>
                    <th className="px-4 py-3 text-right">Total Setoran</th>
                    <th className="px-4 py-3 text-right">Total Penarikan</th>
                    <th className="px-4 py-3 text-right">Saldo Saat Ini</th>
                    <th className="px-4 py-3 text-right">Aksi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-gray-100">
                  {loading ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Memuat data tabungan...
                      </td>
                    </tr>
                  ) : filteredEmployees.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                        Belum ada data potongan tabungan dari payroll.
                      </td>
                    </tr>
                  ) : (
                    paginatedEmployees.map((emp) => (
                      <tr key={emp.employee_id} className="hover:bg-gray-50/60">
                        <td className="px-4 py-3">
                          <div className="font-medium text-gray-900">{emp.nama_lengkap}</div>
                          <div className="text-xs text-gray-500">
                            {emp.kode_karyawan || "-"} • {emp.status_karyawan}
                          </div>
                        </td>
                        <td className="px-4 py-3 text-gray-600">{emp.divisi}</td>
                        <td className="px-4 py-3 text-right text-[#639922]">
                          {formatRp(emp.total_setoran)}
                        </td>
                        <td className="px-4 py-3 text-right text-[#BA7517]">
                          {formatRp(emp.total_penarikan)}
                        </td>
                        <td className="px-4 py-3 text-right font-semibold text-gray-900">
                          {formatRp(emp.saldo)}
                        </td>
                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-2">
                            <button
                              onClick={() => openMutasiModal(emp)}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                            >
                              <History size={14} /> Mutasi
                            </button>
                            <button
                              onClick={() => openTarikModal(emp)}
                              disabled={emp.saldo <= 0}
                              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#5005A6] hover:bg-[#3b047a] disabled:opacity-40 rounded-lg"
                            >
                              <Banknote size={14} /> Tarik
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            {totalPages > 1 && (
              <div style={{ padding: "12px 20px", borderTop: "1px solid #e5e7eb", display: "flex", alignItems: "center", justifyContent: "space-between", fontSize: 12, color: "#6b7280" }}>
                <span>Halaman {currentPage} dari {totalPages} ({filteredEmployees.length} karyawan)</span>
                <div style={{ display: "flex", gap: 6 }}>
                  <button
                    disabled={currentPage <= 1}
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    style={{ padding: "4px 10px", border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", cursor: currentPage <= 1 ? "not-allowed" : "pointer", opacity: currentPage <= 1 ? 0.5 : 1, display: "inline-flex", alignItems: "center" }}
                  >
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    disabled={currentPage >= totalPages}
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    style={{ padding: "4px 10px", border: "1px solid #d1d5db", borderRadius: 6, background: "#fff", cursor: currentPage >= totalPages ? "not-allowed" : "pointer", opacity: currentPage >= totalPages ? 0.5 : 1, display: "inline-flex", alignItems: "center" }}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>
      </div>

      {/* Modal Mutasi */}
      {mutasiEmp && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-xl w-full max-h-[85vh] flex flex-col overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">Mutasi Tabungan — {mutasiEmp.nama_lengkap}</h3>
                <p className="text-xs text-gray-500">Saldo saat ini: {formatRp(mutasiEmp.saldo)}</p>
              </div>
              <button onClick={() => setMutasiEmp(null)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <div className="p-5 overflow-y-auto flex-1">
              {loadingMutasi ? (
                <div className="text-center py-8 text-sm text-gray-500">Memuat riwayat mutasi...</div>
              ) : mutasiList.length === 0 ? (
                <div className="text-center py-8 text-sm text-gray-500">Belum ada mutasi.</div>
              ) : (
                <div className="space-y-2">
                  {mutasiList.map((m, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-3 rounded-lg border border-gray-100 bg-gray-50/50"
                    >
                      <div>
                        <div className="text-sm font-medium text-gray-900">{m.keterangan}</div>
                        <div className="text-xs text-gray-500">
                          {m.tanggal?.slice(0, 10)} • {m.kategori}
                        </div>
                      </div>
                      <div
                        className={`text-sm font-semibold ${
                          m.jenis === "SETORAN" ? "text-[#639922]" : "text-[#E24B4A]"
                        }`}
                      >
                        {m.jenis === "SETORAN" ? "+" : "-"}
                        {formatRp(m.nominal)}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tarik Tabungan */}
      {tarikEmp && (
        <div className="fixed inset-0 z-50 bg-black/40 flex items-center justify-center p-4">
          <div className="bg-white rounded-xl max-w-md w-full overflow-hidden">
            <div className="px-5 py-4 border-b border-gray-200 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-gray-900">Tarik Tabungan</h3>
                <p className="text-xs text-gray-500">
                  {tarikEmp.nama_lengkap} • Saldo: {formatRp(tarikEmp.saldo)}
                </p>
              </div>
              <button onClick={() => setTarikEmp(null)} className="text-gray-400 hover:text-gray-600">
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSubmitTarik} className="p-5 space-y-4">
              {tarikError && (
                <div className="p-3 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                  {tarikError}
                </div>
              )}
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Tanggal Penarikan</label>
                <input
                  type="date"
                  required
                  value={tarikTanggal}
                  onChange={(e) => setTarikTanggal(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Kategori</label>
                <select
                  value={tarikKategori}
                  onChange={(e) => setTarikKategori(e.target.value as "LEBARAN" | "RESIGN" | "LAINNYA")}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                >
                  <option value="LEBARAN">Lebaran (Tahunan)</option>
                  <option value="RESIGN">Resign</option>
                  <option value="LAINNYA">Lainnya</option>
                </select>
              </div>
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-xs font-medium text-gray-700">Nominal Penarikan (Rp)</label>
                  <button
                    type="button"
                    onClick={() => setTarikNominal(String(tarikEmp.saldo))}
                    className="text-xs text-[#5005A6] hover:underline"
                  >
                    Tarik Semua
                  </button>
                </div>
                <input
                  type="number"
                  required
                  min={1}
                  max={tarikEmp.saldo}
                  value={tarikNominal}
                  onChange={(e) => setTarikNominal(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-gray-700 mb-1">Keterangan (Opsional)</label>
                <input
                  type="text"
                  placeholder="Misal: Pencairan tabungan Lebaran 2026"
                  value={tarikKeterangan}
                  onChange={(e) => setTarikKeterangan(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-gray-300 rounded-lg"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setTarikEmp(null)}
                  className="px-4 py-2 text-sm text-gray-700 bg-gray-100 hover:bg-gray-200 rounded-lg"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submittingTarik}
                  className="px-4 py-2 text-sm font-medium text-white bg-[#5005A6] hover:bg-[#3b047a] disabled:opacity-50 rounded-lg"
                >
                  {submittingTarik ? "Menyimpan..." : "Simpan Penarikan"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </>
  );
}
