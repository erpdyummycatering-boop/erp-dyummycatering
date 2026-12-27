"use client";

import { useState, useEffect, Fragment } from "react";
import {
  Layers,
  Calendar,
  Search,
  FileSpreadsheet,
  PieChart as PieIcon,
  Table,
  BarChart3,
  ArrowUpDown,
  ChevronUp,
  ChevronDown,
} from "lucide-react";
import {
  ResponsiveContainer,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  Legend,
  PieChart,
  Pie,
  Cell,
} from "recharts";
import { toast } from "sonner";
import * as XLSX from "xlsx";
import { Pagination } from "@/components/ui/Pagination";

const PIE_COLORS = [
  "#0077B6",
  "#378ADD",
  "#15803d",
  "#009FE7",
  "#f59e0b",
  "#ef4444",
  "#06b6d4",
  "#8b5cf6",
  "#ec4899",
  "#64748b",
];

export default function SalesByProductReportPage() {
  const todayStr = new Date().toISOString().split("T")[0];
  const [timeUnit, setTimeUnit] = useState<"date" | "week" | "month" | "year">("date");
  const [dateFrom, setDateFrom] = useState(todayStr);
  const [dateTo, setDateTo] = useState(todayStr);
  const [search, setSearch] = useState("");

  // Pie Chart Metric: "omset" or "qty"
  const [pieMetric, setPieMetric] = useState<"omset" | "qty">("omset");

  // Table View Tab: "standard" (Rincian Tabel) vs "pivot" (Tabel Pivot Waktu Horizontal)
  const [tableTab, setTableTab] = useState<"standard" | "pivot">("standard");
  const [pivotMetric, setPivotMetric] = useState<"qty" | "omset" | "both">("both");

  // Pagination, Search & Sorting State
  const [page, setPage] = useState(1);
  const [limit, setLimit] = useState(10);
  const [tableSearch, setTableSearch] = useState("");
  const [sortBy, setSortBy] = useState<string>("total_omset");
  const [sortDir, setSortDir] = useState<"asc" | "desc">("desc");

  const toggleSort = (colKey: string) => {
    if (sortBy === colKey) {
      setSortDir((prev) => (prev === "asc" ? "desc" : "asc"));
    } else {
      setSortBy(colKey);
      setSortDir("asc");
    }
  };

  const renderSortIndicator = (colKey: string) => {
    if (sortBy !== colKey) {
      return <ArrowUpDown size={12} color="#9ca3af" style={{ marginLeft: 4, display: "inline-block", verticalAlign: "middle" }} />;
    }
    return sortDir === "asc" ? (
      <ChevronUp size={13} color="#0077B6" style={{ marginLeft: 4, display: "inline-block", verticalAlign: "middle" }} />
    ) : (
      <ChevronDown size={13} color="#0077B6" style={{ marginLeft: 4, display: "inline-block", verticalAlign: "middle" }} />
    );
  };

  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchReport = async () => {
    setLoading(true);
    try {
      const q = new URLSearchParams({
        time_unit: timeUnit,
        search,
      });
      if (dateFrom) q.append("date_from", dateFrom);
      if (dateTo) q.append("date_to", dateTo);

      const res = await fetch(`/api/sekar-langit/reports/sales-by-product?${q.toString()}`);
      if (!res.ok) throw new Error("Gagal memuat laporan penjualan produk");
      const json = await res.json();
      setData(json);
    } catch (err: any) {
      toast.error(err.message || "Gagal memuat laporan");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchReport();
  }, [timeUnit, dateFrom, dateTo]);

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    fetchReport();
  };

  const handleExportXLSX = () => {
    if (!data?.products || data.products.length === 0) {
      return toast.error("Tidak ada data produk untuk diekspor");
    }
    const wb = XLSX.utils.book_new();

    // Sheet 1: Tabel Penjualan per Produk
    const rows = data.products.map((p: any, idx: number) => ({
      No: idx + 1,
      SKU: p.sku || "-",
      "Nama Produk": p.product_name + (p.is_half_portion ? " (½ Porsi)" : ""),
      Kategori: p.category_name,
      "Kuantitas Terjual (Qty)": Number(p.total_qty || 0),
      "Harga Rata-Rata (Rp)": Number(p.avg_price || 0),
      "Total Penjualan (Rp)": Number(p.total_omset || 0),
    }));
    const ws = XLSX.utils.json_to_sheet(rows);
    XLSX.utils.book_append_sheet(wb, ws, "Penjualan Produk");

    // Sheet 2: Tren Waktu
    if (data.time_series && data.time_series.length > 0) {
      const timeRows = data.time_series.map((t: any, idx: number) => ({
        No: idx + 1,
        "Periode Waktu": t.time_label,
        "Total Qty (Pcs)": Number(t.total_qty || 0),
        "Total Omset (Rp)": Number(t.total_omset || 0),
      }));
      const wsTime = XLSX.utils.json_to_sheet(timeRows);
      XLSX.utils.book_append_sheet(wb, wsTime, `Tren ${timeUnit.toUpperCase()}`);
    }

    // Sheet 3: Pivot Waktu Horisontal
    if (data.time_series && data.time_series.length > 0 && data.products && data.products.length > 0) {
      const timeLabels: string[] = data.time_series.map((t: any) => t.time_label);
      const pivotMap: Record<string, Record<string, { qty: number; omset: number }>> = {};
      (data.product_time_pivot || []).forEach((row: any) => {
        if (!pivotMap[row.product_id]) pivotMap[row.product_id] = {};
        pivotMap[row.product_id][row.time_label] = {
          qty: Number(row.total_qty || 0),
          omset: Number(row.total_omset || 0),
        };
      });

      const pivotRows = data.products.map((p: any, idx: number) => {
        const rowObj: Record<string, any> = {
          No: idx + 1,
          SKU: p.sku || "-",
          "Nama Produk": p.product_name + (p.is_half_portion ? " (½ Porsi)" : ""),
          Kategori: p.category_name,
        };
        timeLabels.forEach((tl) => {
          const val = pivotMap[p.product_id]?.[tl] || { qty: 0, omset: 0 };
          rowObj[`${tl} (Qty)`] = val.qty;
          rowObj[`${tl} (Rp)`] = val.omset;
        });
        rowObj["Total Qty"] = Number(p.total_qty || 0);
        rowObj["Total Omset (Rp)"] = Number(p.total_omset || 0);
        return rowObj;
      });

      const wsPivot = XLSX.utils.json_to_sheet(pivotRows);
      XLSX.utils.book_append_sheet(wb, wsPivot, `Pivot ${timeUnit.toUpperCase()}`);
    }

    XLSX.writeFile(wb, `Laporan_Penjualan_Produk_${timeUnit}.xlsx`);
    toast.success("Laporan penjualan produk berhasil diexport ke Excel!");
  };

  return (
    <div style={{ maxWidth: 1280, margin: "0 auto", paddingBottom: 50 }}>
      {/* Header */}
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20, flexWrap: "wrap", gap: 12 }}>
        <div>
          <h1 style={{ fontSize: 24, fontWeight: 800, color: "#1f2937", margin: 0, letterSpacing: "-0.02em", display: "flex", alignItems: "center", gap: 10 }}>
            <Layers size={26} color="#0077B6" /> Laporan Penjualan Berdasarkan Produk
          </h1>
          <p style={{ fontSize: 13, color: "#6b7280", marginTop: 4 }}>
            Visualisasi grafik tren waktu (Tgl / Pekan / Bulan / Tahun) & tabel detail rincian produk, qty, dan angka rupiah
          </p>
        </div>

        <button
          onClick={handleExportXLSX}
          style={{
            padding: "10px 18px",
            background: "#f0fdf4",
            color: "#16a34a",
            border: "1.5px solid #86efac",
            borderRadius: 10,
            fontSize: 13,
            fontWeight: 700,
            cursor: "pointer",
            display: "flex",
            alignItems: "center",
            gap: 8,
            boxShadow: "0 2px 6px rgba(22, 163, 74, 0.12)",
          }}
        >
          <FileSpreadsheet size={16} /> Export XLSX
        </button>
      </div>

      {/* Filter Toolbar */}
      <div
        style={{
          background: "white",
          borderRadius: 14,
          padding: "14px 18px",
          border: "1px solid #e5e7eb",
          marginBottom: 20,
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          flexWrap: "wrap",
          gap: 12,
        }}
      >
        {/* Metrik Waktu Horizontal Buttons */}
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <span style={{ fontSize: 12, fontWeight: 700, color: "#4b5563" }}>Metrik Waktu:</span>
          <div style={{ background: "#f3f4f6", padding: 4, borderRadius: 10, display: "flex", gap: 4 }}>
            <button
              onClick={() => {
                setTimeUnit("date");
                const today = new Date().toISOString().split("T")[0];
                if (!dateFrom && !dateTo) {
                  setDateFrom(today);
                  setDateTo(today);
                }
              }}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                border: "none",
                background: timeUnit === "date" ? "#0077B6" : "transparent",
                color: timeUnit === "date" ? "white" : "#4b5563",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Harian (Tanggal)
            </button>
            <button
              onClick={() => setTimeUnit("week")}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                border: "none",
                background: timeUnit === "week" ? "#0077B6" : "transparent",
                color: timeUnit === "week" ? "white" : "#4b5563",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Pekan (Mingguan)
            </button>
            <button
              onClick={() => setTimeUnit("month")}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                border: "none",
                background: timeUnit === "month" ? "#0077B6" : "transparent",
                color: timeUnit === "month" ? "white" : "#4b5563",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Bulanan
            </button>
            <button
              onClick={() => setTimeUnit("year")}
              style={{
                padding: "6px 12px",
                borderRadius: 6,
                border: "none",
                background: timeUnit === "year" ? "#0077B6" : "transparent",
                color: timeUnit === "year" ? "white" : "#4b5563",
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
              }}
            >
              Tahunan
            </button>
          </div>
        </div>

        {/* Date Range Picker & Search */}
        <div style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
          <div style={{ display: "flex", alignItems: "center", gap: 6, background: "#f9fafb", padding: "5px 10px", borderRadius: 8, border: "1px solid #d1d5db" }}>
            <Calendar size={14} color="#6b7280" />
            <input
              type="date"
              value={dateFrom}
              onChange={(e) => setDateFrom(e.target.value)}
              title="Dari Tanggal"
              style={{ border: "none", background: "transparent", outline: "none", fontSize: 12, color: "#374151" }}
            />
            <span style={{ color: "#9ca3af", fontSize: 12 }}>s/d</span>
            <input
              type="date"
              value={dateTo}
              onChange={(e) => setDateTo(e.target.value)}
              title="Sampai Tanggal"
              style={{ border: "none", background: "transparent", outline: "none", fontSize: 12, color: "#374151" }}
            />
            <button
              type="button"
              onClick={() => {
                const today = new Date().toISOString().split("T")[0];
                setDateFrom(today);
                setDateTo(today);
              }}
              style={{
                background: "#eef2ff",
                color: "#4338ca",
                border: "none",
                borderRadius: 4,
                padding: "2px 6px",
                fontSize: 11,
                cursor: "pointer",
                fontWeight: 700,
              }}
              title="Set rentang tanggal ke Hari Ini"
            >
              Hari Ini
            </button>
            {(dateFrom || dateTo) && (
              <button
                type="button"
                onClick={() => { setDateFrom(""); setDateTo(""); }}
                style={{ background: "#e5e7eb", border: "none", borderRadius: 4, padding: "2px 6px", fontSize: 11, cursor: "pointer", fontWeight: 700, color: "#6b7280" }}
                title="Hapus Filter Tanggal"
              >
                ✕
              </button>
            )}
          </div>

          <form onSubmit={handleSearchSubmit} style={{ display: "flex", gap: 6 }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
              <input
                type="text"
                placeholder="Cari produk / SKU..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                style={{ padding: "6px 10px 6px 30px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 12, outline: "none" }}
              />
            </div>
            <button
              type="submit"
              style={{ padding: "6px 12px", background: "#0077B6", color: "white", border: "none", borderRadius: 8, fontSize: 12, fontWeight: 700, cursor: "pointer" }}
            >
              Cari
            </button>
          </form>
        </div>
      </div>

      {/* Summary KPI Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: 14, marginBottom: 20 }}>
        <div style={{ background: "white", borderRadius: 12, padding: 16, border: "1px solid #e5e7eb" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase" }}>Total Produk Terjual</span>
          <p style={{ fontSize: 24, fontWeight: 900, color: "#111827", margin: "4px 0 0" }}>
            {data?.summary?.total_products || 0} <span style={{ fontSize: 13, fontWeight: 600, color: "#6b7280" }}>item</span>
          </p>
        </div>
        <div style={{ background: "white", borderRadius: 12, padding: 16, border: "1px solid #e5e7eb" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase" }}>Total Kuantitas (Qty)</span>
          <p style={{ fontSize: 24, fontWeight: 900, color: "#15803d", margin: "4px 0 0" }}>
            {Number(data?.summary?.total_qty || 0).toLocaleString("id-ID")} <span style={{ fontSize: 13, fontWeight: 600, color: "#6b7280" }}>pcs</span>
          </p>
        </div>
        <div style={{ background: "white", borderRadius: 12, padding: 16, border: "1px solid #e5e7eb" }}>
          <span style={{ fontSize: 11, fontWeight: 700, color: "#6b7280", textTransform: "uppercase" }}>Total Angka Rupiah (Omset)</span>
          <p style={{ fontSize: 24, fontWeight: 900, color: "#0077B6", margin: "4px 0 0" }}>
            Rp {Number(data?.summary?.total_omset || 0).toLocaleString("id-ID")}
          </p>
          {data?.summary?.total_shipping_fee > 0 && (
            <p style={{ fontSize: 11, color: "#6b7280", margin: "4px 0 0" }}>
              Produk: Rp {Number(data?.summary?.total_product_omset || 0).toLocaleString("id-ID")} + Ongkir: Rp {Number(data?.summary?.total_shipping_fee || 0).toLocaleString("id-ID")}
            </p>
          )}
        </div>
      </div>

      {/* Charts Grid: Bar Chart Waktu & Pie Chart Produk */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(420px, 1fr))", gap: 20, marginBottom: 24 }}>
        {/* Chart 1: Bar Chart Metrik Horizontal Waktu */}
        <div style={{ background: "white", borderRadius: 16, padding: 20, border: "1px solid #e5e7eb" }}>
          <h3 style={{ fontSize: 15, fontWeight: 800, color: "#111827", margin: "0 0 4px" }}>
            Grafik Penjualan terhadap Waktu ({timeUnit.toUpperCase()})
          </h3>
          <p style={{ fontSize: 12, color: "#6b7280", margin: "0 0 16px" }}>
            Metrik horizontal: {timeUnit === "date" ? "Tanggal" : timeUnit === "week" ? "Pekan (Mingguan)" : timeUnit === "month" ? "Bulan" : "Tahun"}
          </p>

          <div style={{ height: 280, width: "100%", minWidth: 0 }}>
            {loading ? (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "#9ca3af" }}>
                Memuat grafik tren...
              </div>
            ) : (data?.time_series || []).length === 0 ? (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "#9ca3af" }}>
                Tidak ada data penjualan pada periode ini.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260}>
                <BarChart data={data?.time_series || []}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                  <XAxis dataKey="time_label" stroke="#9ca3af" fontSize={11} tickLine={false} />
                  <YAxis yAxisId="left" stroke="#0077B6" fontSize={11} tickLine={false} tickFormatter={(v) => `Rp${v / 1000}k`} />
                  <YAxis yAxisId="right" orientation="right" stroke="#15803d" fontSize={11} tickLine={false} />
                  <Tooltip
                    formatter={(val: any, name: any) =>
                      name === "Omset (Rp)"
                        ? [`Rp ${Number(val).toLocaleString("id-ID")}`, name]
                        : [`${Number(val).toLocaleString("id-ID")} pcs`, name]
                    }
                    contentStyle={{ borderRadius: 8, border: "1px solid #e5e7eb", fontWeight: 700 }}
                  />
                  <Legend wrapperStyle={{ fontSize: 12, fontWeight: 600 }} />
                  <Bar yAxisId="left" dataKey="total_omset" name="Omset (Rp)" fill="#0077B6" radius={[4, 4, 0, 0]} />
                  <Bar yAxisId="right" dataKey="total_qty" name="Qty (Pcs)" fill="#22c55e" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Chart 2: Pie Chart Pangsa Penjualan by Produk */}
        <div style={{ background: "white", borderRadius: 16, padding: 20, border: "1px solid #e5e7eb" }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 6, flexWrap: "wrap", gap: 8 }}>
            <div>
              <h3 style={{ fontSize: 15, fontWeight: 800, color: "#111827", margin: 0, display: "flex", alignItems: "center", gap: 6 }}>
                <PieIcon size={18} color="#0077B6" /> Proporsi Penjualan per Produk
              </h3>
              <p style={{ fontSize: 12, color: "#6b7280", margin: "2px 0 0" }}>
                Pangsa kontribusi produk berdasarkan {pieMetric === "omset" ? "Angka Rupiah (Omset)" : "Total Kuantitas (Qty)"}
              </p>
            </div>

            {/* Switcher: Omset vs Qty */}
            <div style={{ background: "#f3f4f6", borderRadius: 8, padding: 3, display: "flex", gap: 4 }}>
              <button
                onClick={() => setPieMetric("omset")}
                style={{
                  padding: "4px 10px",
                  borderRadius: 6,
                  border: "none",
                  background: pieMetric === "omset" ? "#0077B6" : "transparent",
                  color: pieMetric === "omset" ? "white" : "#4b5563",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Omset (Rp)
              </button>
              <button
                onClick={() => setPieMetric("qty")}
                style={{
                  padding: "4px 10px",
                  borderRadius: 6,
                  border: "none",
                  background: pieMetric === "qty" ? "#15803d" : "transparent",
                  color: pieMetric === "qty" ? "white" : "#4b5563",
                  fontSize: 11,
                  fontWeight: 700,
                  cursor: "pointer",
                }}
              >
                Kuantitas (Pcs)
              </button>
            </div>
          </div>

          <div style={{ height: 280, width: "100%", minWidth: 0 }}>
            {loading ? (
              <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "#9ca3af" }}>
                Memuat pie chart...
              </div>
            ) : (() => {
                const prods = data?.products || [];
                if (prods.length === 0) {
                  return (
                    <div style={{ display: "flex", height: "100%", alignItems: "center", justifyContent: "center", color: "#9ca3af" }}>
                      Tidak ada data produk pada periode ini.
                    </div>
                  );
                }

                // Sort by chosen metric
                const sorted = [...prods].sort((a: any, b: any) => {
                  return pieMetric === "omset"
                    ? Number(b.total_omset || 0) - Number(a.total_omset || 0)
                    : Number(b.total_qty || 0) - Number(a.total_qty || 0);
                });

                // Top 7 items + "Lainnya"
                const topItems = sorted.slice(0, 7).map((p: any) => ({
                  name: p.product_name + (p.is_half_portion ? " (½)" : ""),
                  value: pieMetric === "omset" ? Number(p.total_omset || 0) : Number(p.total_qty || 0),
                }));

                const otherItems = sorted.slice(7);
                if (otherItems.length > 0) {
                  const otherTotal = otherItems.reduce((acc: number, cur: any) => {
                    return acc + (pieMetric === "omset" ? Number(cur.total_omset || 0) : Number(cur.total_qty || 0));
                  }, 0);
                  topItems.push({
                    name: `Lainnya (${otherItems.length} produk)`,
                    value: otherTotal,
                  });
                }

                return (
                  <ResponsiveContainer width="100%" height="100%" minWidth={0} minHeight={260}>
                    <PieChart>
                      <Pie
                        data={topItems}
                        cx="50%"
                        cy="50%"
                        innerRadius={50}
                        outerRadius={85}
                        paddingAngle={3}
                        dataKey="value"
                        label={({ percent }: any) => ((percent || 0) >= 0.04 ? `${((percent || 0) * 100).toFixed(0)}%` : "")}
                        labelLine={false}
                      >
                        {topItems.map((_, index) => (
                          <Cell key={`cell-${index}`} fill={PIE_COLORS[index % PIE_COLORS.length]} />
                        ))}
                      </Pie>
                      <Tooltip
                        formatter={(val: any, name: any, item: any) => {
                          const total = topItems.reduce((acc, it) => acc + it.value, 0);
                          const pct = total > 0 ? ((Number(val) / total) * 100).toFixed(1) : "0";
                          const formattedVal =
                            pieMetric === "omset"
                              ? `Rp ${Number(val).toLocaleString("id-ID")} (${pct}%)`
                              : `${Number(val).toLocaleString("id-ID")} pcs (${pct}%)`;
                          return [formattedVal, `${item?.payload?.name || name}`];
                        }}
                        contentStyle={{
                          borderRadius: 10,
                          border: "1px solid #e5e7eb",
                          fontWeight: 700,
                          boxShadow: "0 4px 12px rgba(0,0,0,0.08)",
                          padding: "8px 12px",
                        }}
                      />
                      <Legend wrapperStyle={{ fontSize: 11, fontWeight: 600 }} />
                    </PieChart>
                  </ResponsiveContainer>
                );
              })()}
          </div>
        </div>
      </div>

      {/* Tabel Utama & Pivot Waktu Section */}
      <div style={{ background: "white", borderRadius: 14, border: "1px solid #e5e7eb", maxWidth: "100%" }}>
        {/* Header Section with Sub-Tabs */}
        <div style={{ padding: "16px 20px", borderBottom: "1px solid #e5e7eb", display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 14 }}>
          {/* Sub-Tabs: Rincian Tabel per Produk vs Tabel Pivot Waktu */}
          <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
            <div style={{ background: "#f3f4f6", padding: 4, borderRadius: 10, display: "flex", gap: 4 }}>
              <button
                type="button"
                onClick={() => setTableTab("standard")}
                style={{
                  padding: "7px 14px",
                  borderRadius: 7,
                  border: "none",
                  background: tableTab === "standard" ? "#0077B6" : "transparent",
                  color: tableTab === "standard" ? "white" : "#4b5563",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <Table size={15} /> Rincian Tabel Penjualan
              </button>
              <button
                type="button"
                onClick={() => setTableTab("pivot")}
                style={{
                  padding: "7px 14px",
                  borderRadius: 7,
                  border: "none",
                  background: tableTab === "pivot" ? "#0077B6" : "transparent",
                  color: tableTab === "pivot" ? "white" : "#4b5563",
                  fontSize: 13,
                  fontWeight: 700,
                  cursor: "pointer",
                  display: "flex",
                  alignItems: "center",
                  gap: 6,
                }}
              >
                <BarChart3 size={15} /> Tabel Pivot Waktu ({timeUnit.toUpperCase()})
              </button>
            </div>

            {tableTab === "pivot" && (
              <div style={{ background: "#f3f4f6", padding: 3, borderRadius: 8, display: "flex", gap: 3, marginLeft: 6 }}>
                <button
                  type="button"
                  onClick={() => setPivotMetric("both")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    border: "none",
                    background: pivotMetric === "both" ? "#0077B6" : "transparent",
                    color: pivotMetric === "both" ? "white" : "#4b5563",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Qty & Omset
                </button>
                <button
                  type="button"
                  onClick={() => setPivotMetric("qty")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    border: "none",
                    background: pivotMetric === "qty" ? "#15803d" : "transparent",
                    color: pivotMetric === "qty" ? "white" : "#4b5563",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Hanya Qty
                </button>
                <button
                  type="button"
                  onClick={() => setPivotMetric("omset")}
                  style={{
                    padding: "4px 10px",
                    borderRadius: 6,
                    border: "none",
                    background: pivotMetric === "omset" ? "#0077B6" : "transparent",
                    color: pivotMetric === "omset" ? "white" : "#4b5563",
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: "pointer",
                  }}
                >
                  Hanya Omset
                </button>
              </div>
            )}
          </div>

          {/* Right Toolbar */}
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <div style={{ position: "relative" }}>
              <Search size={14} style={{ position: "absolute", left: 10, top: "50%", transform: "translateY(-50%)", color: "#9ca3af" }} />
              <input
                type="text"
                placeholder="Cari di tabel..."
                value={tableSearch}
                onChange={(e) => {
                  setTableSearch(e.target.value);
                  setPage(1);
                }}
                style={{ padding: "6px 12px 6px 30px", borderRadius: 8, border: "1px solid #d1d5db", fontSize: 12, outline: "none", width: 180 }}
              />
            </div>

            <button
              type="button"
              onClick={handleExportXLSX}
              style={{
                padding: "6px 12px",
                background: "#f0fdf4",
                color: "#16a34a",
                border: "1.5px solid #86efac",
                borderRadius: 8,
                fontSize: 12,
                fontWeight: 700,
                cursor: "pointer",
                display: "flex",
                alignItems: "center",
                gap: 6,
                boxShadow: "0 1px 3px rgba(22, 163, 74, 0.1)",
              }}
              title="Download Excel (.xlsx) Lengkap beserta Sheet Pivot"
            >
              <FileSpreadsheet size={15} /> Export Excel
            </button>

            <span style={{ fontSize: 12, fontWeight: 700, color: "#0077B6", background: "#e0f2fe", padding: "4px 10px", borderRadius: 20 }}>
              {data?.products?.length || 0} Total Produk
            </span>
          </div>
        </div>

        {(() => {
          const allProds = data?.products || [];
          const filteredProds = allProds.filter((p: any) => {
            if (!tableSearch.trim()) return true;
            const q = tableSearch.toLowerCase().trim();
            return (
              (p.sku && p.sku.toLowerCase().includes(q)) ||
              (p.product_name && p.product_name.toLowerCase().includes(q)) ||
              (p.category_name && p.category_name.toLowerCase().includes(q))
            );
          });

          const sortedProds = [...filteredProds].sort((a: any, b: any) => {
            if (["avg_price", "total_qty", "total_omset"].includes(sortBy)) {
              const valA = Number(a[sortBy] || 0);
              const valB = Number(b[sortBy] || 0);
              return sortDir === "asc" ? valA - valB : valB - valA;
            }
            const valA = (a[sortBy] ?? "").toString().toLowerCase();
            const valB = (b[sortBy] ?? "").toString().toLowerCase();
            return sortDir === "asc" ? valA.localeCompare(valB) : valB.localeCompare(valA);
          });

          const totalItems = sortedProds.length;
          const totalPages = Math.max(1, Math.ceil(totalItems / limit));
          const safePage = Math.min(page, totalPages);
          const startIndex = (safePage - 1) * limit;
          const pagedProducts = sortedProds.slice(startIndex, startIndex + limit);

          const timeSeries = data?.time_series || [];
          const timeLabels: string[] = timeSeries.map((t: any) => t.time_label);

          // Build pivot mapping: pivotMap[product_id][time_label] = { qty, omset }
          const pivotMap: Record<string, Record<string, { qty: number; omset: number }>> = {};
          (data?.product_time_pivot || []).forEach((row: any) => {
            if (!pivotMap[row.product_id]) pivotMap[row.product_id] = {};
            pivotMap[row.product_id][row.time_label] = {
              qty: Number(row.total_qty || 0),
              omset: Number(row.total_omset || 0),
            };
          });

          if (tableTab === "pivot") {
            return (
              <>
                <div className="datagrid-sticky-container" style={{ maxHeight: "68vh", overflowX: "auto" }}>
                  <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, textAlign: "left", fontSize: 12, whiteSpace: "nowrap" }}>
                    <thead>
                      <tr style={{ background: "#f9fafb", color: "#374151", fontWeight: 700, fontSize: 11, textTransform: "uppercase" }}>
                        <th style={{ position: "sticky", top: 0, left: 0, zIndex: 30, background: "#f9fafb", borderBottom: "2px solid #e5e7eb", padding: "12px 14px", minWidth: 45 }}>
                          No
                        </th>
                        <th onClick={() => toggleSort("product_name")} style={{ position: "sticky", top: 0, left: 45, zIndex: 30, background: "#f9fafb", borderBottom: "2px solid #e5e7eb", padding: "12px 14px", minWidth: 200, boxShadow: "2px 0 5px -2px rgba(0,0,0,0.1)", cursor: "pointer", userSelect: "none" }}>
                          Nama Produk {renderSortIndicator("product_name")}
                        </th>
                        {timeLabels.map((tl) => (
                          <th
                            key={tl}
                            colSpan={pivotMetric === "both" ? 2 : 1}
                            style={{
                              position: "sticky",
                              top: 0,
                              zIndex: 10,
                              background: "#f9fafb",
                              borderBottom: "2px solid #e5e7eb",
                              padding: "10px 14px",
                              textAlign: "center",
                              borderLeft: "1px solid #e5e7eb",
                            }}
                          >
                            {tl}
                          </th>
                        ))}
                        <th
                          colSpan={pivotMetric === "both" ? 2 : 1}
                          style={{
                            position: "sticky",
                            top: 0,
                            zIndex: 10,
                            background: "#e0f2fe",
                            color: "#0077B6",
                            borderBottom: "2px solid #bae6fd",
                            padding: "10px 14px",
                            textAlign: "center",
                            borderLeft: "2px solid #7dd3fc",
                          }}
                        >
                          Total Akumulasi
                        </th>
                      </tr>
                      {pivotMetric === "both" && (
                        <tr style={{ background: "#f3f4f6", color: "#6b7280", fontWeight: 700, fontSize: 10 }}>
                          <th style={{ position: "sticky", top: 38, left: 0, zIndex: 30, background: "#f3f4f6", borderBottom: "1px solid #e5e7eb" }}></th>
                          <th style={{ position: "sticky", top: 38, left: 45, zIndex: 30, background: "#f3f4f6", borderBottom: "1px solid #e5e7eb", boxShadow: "2px 0 5px -2px rgba(0,0,0,0.1)" }}></th>
                          {timeLabels.map((tl) => (
                            <Fragment key={`sub-${tl}`}>
                              <th style={{ position: "sticky", top: 38, zIndex: 10, background: "#f3f4f6", borderBottom: "1px solid #e5e7eb", borderLeft: "1px solid #e5e7eb", padding: "4px 8px", textAlign: "right" }}>Qty</th>
                              <th style={{ position: "sticky", top: 38, zIndex: 10, background: "#f3f4f6", borderBottom: "1px solid #e5e7eb", padding: "4px 8px", textAlign: "right" }}>Omset</th>
                            </Fragment>
                          ))}
                          <th style={{ position: "sticky", top: 38, zIndex: 10, background: "#e0f2fe", color: "#0077B6", borderBottom: "1px solid #bae6fd", borderLeft: "2px solid #7dd3fc", padding: "4px 8px", textAlign: "right" }}>Qty</th>
                          <th style={{ position: "sticky", top: 38, zIndex: 10, background: "#e0f2fe", color: "#0077B6", borderBottom: "1px solid #bae6fd", padding: "4px 8px", textAlign: "right" }}>Omset</th>
                        </tr>
                      )}
                    </thead>
                    <tbody>
                      {loading ? (
                        <tr>
                          <td colSpan={2 + timeLabels.length * 2 + 2} style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
                            Memuat data pivot penjualan...
                          </td>
                        </tr>
                      ) : pagedProducts.length === 0 ? (
                        <tr>
                          <td colSpan={2 + timeLabels.length * 2 + 2} style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
                            {tableSearch ? "Tidak ada produk yang cocok dengan pencarian." : "Tidak ada data penjualan pada rentang waktu ini."}
                          </td>
                        </tr>
                      ) : (
                        pagedProducts.map((p: any, idx: number) => (
                          <tr key={p.product_id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                            <td style={{ position: "sticky", left: 0, background: "white", zIndex: 5, padding: "10px 12px", color: "#6b7280", borderBottom: "1px solid #f3f4f6" }}>
                              {startIndex + idx + 1}
                            </td>
                            <td style={{ position: "sticky", left: 45, background: "white", zIndex: 5, padding: "10px 14px", fontWeight: 700, color: "#111827", borderBottom: "1px solid #f3f4f6", boxShadow: "2px 0 5px -2px rgba(0,0,0,0.1)" }}>
                              <div>{p.product_name}</div>
                              <div style={{ fontSize: 10, color: "#6b7280", fontWeight: 500 }}>{p.category_name} {p.sku ? `• ${p.sku}` : ""}</div>
                            </td>
                            {timeLabels.map((tl) => {
                              const cell = pivotMap[p.product_id]?.[tl] || { qty: 0, omset: 0 };
                              const hasSales = cell.qty > 0 || cell.omset > 0;
                              if (pivotMetric === "qty") {
                                return (
                                  <td key={tl} style={{ padding: "10px 12px", textAlign: "right", borderLeft: "1px solid #f3f4f6", borderBottom: "1px solid #f3f4f6", fontWeight: hasSales ? 700 : 400, color: hasSales ? "#15803d" : "#9ca3af" }}>
                                    {cell.qty > 0 ? `${cell.qty} pcs` : "-"}
                                  </td>
                                );
                              }
                              if (pivotMetric === "omset") {
                                return (
                                  <td key={tl} style={{ padding: "10px 12px", textAlign: "right", borderLeft: "1px solid #f3f4f6", borderBottom: "1px solid #f3f4f6", fontWeight: hasSales ? 700 : 400, color: hasSales ? "#0077B6" : "#9ca3af" }}>
                                    {cell.omset > 0 ? `Rp ${Number(cell.omset).toLocaleString("id-ID")}` : "-"}
                                  </td>
                                );
                              }
                              return (
                                <Fragment key={tl}>
                                  <td style={{ padding: "10px 8px", textAlign: "right", borderLeft: "1px solid #f3f4f6", borderBottom: "1px solid #f3f4f6", fontWeight: cell.qty > 0 ? 700 : 400, color: cell.qty > 0 ? "#15803d" : "#9ca3af" }}>
                                    {cell.qty > 0 ? cell.qty : "-"}
                                  </td>
                                  <td style={{ padding: "10px 8px", textAlign: "right", borderBottom: "1px solid #f3f4f6", fontWeight: cell.omset > 0 ? 700 : 400, color: cell.omset > 0 ? "#0077B6" : "#9ca3af" }}>
                                    {cell.omset > 0 ? `Rp ${Number(cell.omset).toLocaleString("id-ID")}` : "-"}
                                  </td>
                                </Fragment>
                              );
                            })}

                            {/* Total Akumulasi Columns */}
                            {pivotMetric === "qty" && (
                              <td style={{ padding: "10px 14px", textAlign: "right", background: "#f0f9ff", fontWeight: 800, color: "#15803d", borderLeft: "2px solid #7dd3fc", borderBottom: "1px solid #f3f4f6" }}>
                                {Number(p.total_qty || 0).toLocaleString("id-ID")} pcs
                              </td>
                            )}
                            {pivotMetric === "omset" && (
                              <td style={{ padding: "10px 14px", textAlign: "right", background: "#f0f9ff", fontWeight: 800, color: "#0077B6", borderLeft: "2px solid #7dd3fc", borderBottom: "1px solid #f3f4f6" }}>
                                Rp {Number(p.total_omset || 0).toLocaleString("id-ID")}
                              </td>
                            )}
                            {pivotMetric === "both" && (
                              <>
                                <td style={{ padding: "10px 10px", textAlign: "right", background: "#f0f9ff", fontWeight: 800, color: "#15803d", borderLeft: "2px solid #7dd3fc", borderBottom: "1px solid #f3f4f6" }}>
                                  {Number(p.total_qty || 0).toLocaleString("id-ID")}
                                </td>
                                <td style={{ padding: "10px 10px", textAlign: "right", background: "#f0f9ff", fontWeight: 800, color: "#0077B6", borderBottom: "1px solid #f3f4f6" }}>
                                  Rp {Number(p.total_omset || 0).toLocaleString("id-ID")}
                                </td>
                              </>
                            )}
                          </tr>
                        ))
                      )}
                    </tbody>
                  </table>
                </div>

                <Pagination accentColor="#0077B6"
                  page={safePage}
                  totalPages={totalPages}
                  total={totalItems}
                  limit={limit}
                  onChange={(p) => setPage(p)}
                  onLimitChange={(lim) => {
                    setLimit(lim);
                    setPage(1);
                  }}
                />
              </>
            );
          }

          // Default Standard Table View
          return (
            <>
              <div className="datagrid-sticky-container" style={{ maxHeight: "68vh", overflowX: "auto" }}>
                <table style={{ width: "100%", borderCollapse: "separate", borderSpacing: 0, textAlign: "left", fontSize: 13, whiteSpace: "nowrap" }}>
                  <thead>
                    <tr style={{ background: "#fafafa", color: "#6b7280", fontWeight: 700, fontSize: 11, textTransform: "uppercase" }}>
                      <th style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", width: 50 }}>No.</th>
                      <th onClick={() => toggleSort("sku")} style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", width: 110, cursor: "pointer", userSelect: "none" }}>
                        SKU {renderSortIndicator("sku")}
                      </th>
                      <th onClick={() => toggleSort("product_name")} style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", cursor: "pointer", userSelect: "none" }}>
                        Nama Produk {renderSortIndicator("product_name")}
                      </th>
                      <th onClick={() => toggleSort("category_name")} style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", cursor: "pointer", userSelect: "none" }}>
                        Kategori {renderSortIndicator("category_name")}
                      </th>
                      <th onClick={() => toggleSort("avg_price")} style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", textAlign: "right", cursor: "pointer", userSelect: "none" }}>
                        Harga Rata-Rata {renderSortIndicator("avg_price")}
                      </th>
                      <th onClick={() => toggleSort("total_qty")} style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", textAlign: "right", cursor: "pointer", userSelect: "none" }}>
                        Qty Terjual {renderSortIndicator("total_qty")}
                      </th>
                      <th onClick={() => toggleSort("total_omset")} style={{ position: "sticky", top: 0, background: "#f9fafb", zIndex: 10, borderBottom: "2px solid #e5e7eb", padding: "12px 14px", textAlign: "right", cursor: "pointer", userSelect: "none" }}>
                        Total Rupiah (Omset) {renderSortIndicator("total_omset")}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {loading ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
                          Memuat data produk...
                        </td>
                      </tr>
                    ) : pagedProducts.length === 0 ? (
                      <tr>
                        <td colSpan={7} style={{ padding: 40, textAlign: "center", color: "#9ca3af" }}>
                          {tableSearch ? "Tidak ada produk yang sesuai dengan pencarian." : "Tidak ada data penjualan produk ditemukan."}
                        </td>
                      </tr>
                    ) : (
                      pagedProducts.map((p: any, idx: number) => (
                        <tr key={p.product_id} style={{ borderBottom: "1px solid #f3f4f6" }}>
                          <td style={{ padding: "12px 14px", color: "#6b7280", borderBottom: "1px solid #f3f4f6" }}>{startIndex + idx + 1}</td>
                          <td style={{ padding: "12px 14px", fontFamily: "monospace", fontWeight: 700, color: "#0077B6", borderBottom: "1px solid #f3f4f6" }}>
                            {p.sku || "-"}
                          </td>
                          <td style={{ padding: "12px 14px", fontWeight: 700, color: "#111827", borderBottom: "1px solid #f3f4f6" }}>
                            {p.product_name}
                            {p.is_half_portion && (
                              <span style={{ marginLeft: 6, fontSize: 11, background: "#fef3c7", color: "#b45309", padding: "1px 6px", borderRadius: 4, fontWeight: 700 }}>
                                ½ Porsi
                              </span>
                            )}
                          </td>
                          <td style={{ padding: "12px 14px", color: "#4b5563", borderBottom: "1px solid #f3f4f6" }}>
                            {p.category_name}
                          </td>
                          <td style={{ padding: "12px 14px", textAlign: "right", color: "#4b5563", borderBottom: "1px solid #f3f4f6" }}>
                            Rp {Number(p.avg_price || 0).toLocaleString("id-ID")}
                          </td>
                          <td style={{ padding: "12px 14px", textAlign: "right", fontWeight: 800, color: "#15803d", borderBottom: "1px solid #f3f4f6" }}>
                            {Number(p.total_qty || 0).toLocaleString("id-ID")} pcs
                          </td>
                          <td style={{ padding: "12px 14px", textAlign: "right", fontWeight: 800, color: "#0077B6", borderBottom: "1px solid #f3f4f6" }}>
                            Rp {Number(p.total_omset || 0).toLocaleString("id-ID")}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              </div>

              <Pagination accentColor="#0077B6"
                page={safePage}
                totalPages={totalPages}
                total={totalItems}
                limit={limit}
                onChange={(p) => setPage(p)}
                onLimitChange={(lim) => {
                  setLimit(lim);
                  setPage(1);
                }}
              />
            </>
          );
        })()}
      </div>
    </div>
  );
}
