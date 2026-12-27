"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ShoppingBag, Wallet, Receipt, TrendingUp } from "lucide-react";
import { ResponsiveContainer, LineChart, Line, XAxis, YAxis, Tooltip, BarChart, Bar } from "recharts";
import { toast } from "sonner";

const rp = (n: number) => `Rp ${Number(n || 0).toLocaleString("id-ID")}`;

export default function SekarLangitDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [period, setPeriod] = useState<"daily" | "monthly" | "yearly">("daily");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setLoading(true);
    fetch(`/api/sekar-langit/dashboard?period=${period}`)
      .then(async (res) => {
        if (!res.ok) throw new Error("Gagal memuat dashboard");
        setData(await res.json());
      })
      .catch((err) => toast.error(err.message))
      .finally(() => setLoading(false));
  }, [period]);

  const kpis = data?.kpis || {};

  return (
    <div>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 20 }}>
        <div>
          <h1 style={{ margin: 0, fontSize: 24, fontWeight: 800, color: "#134e4a" }}>Dashboard Sekar Langit</h1>
          <p style={{ margin: "4px 0 0", color: "#6b7280" }}>Omzet, piutang, DP, dan tren penjualan catering</p>
        </div>
        <Link href="/sekar-langit/orders" style={{ background: "#0f766e", color: "white", textDecoration: "none", borderRadius: 10, padding: "10px 16px", fontWeight: 700 }}>
          Buat Invoice
        </Link>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: 14, marginBottom: 20 }}>
        {[
          { label: "Omzet", value: rp(kpis.total_omset), icon: TrendingUp },
          { label: "Total Pesanan", value: String(kpis.total_orders || 0), icon: ShoppingBag },
          { label: "DP Diterima", value: rp(kpis.total_dp), icon: Wallet },
          { label: "Sisa Tagihan", value: rp(kpis.total_piutang), icon: Receipt },
        ].map((card) => (
          <div key={card.label} style={{ background: "white", borderRadius: 14, padding: 16, border: "1px solid #ccfbf1" }}>
            <div style={{ display: "flex", justifyContent: "space-between", color: "#0f766e" }}>
              <span style={{ fontSize: 13, color: "#6b7280" }}>{card.label}</span>
              <card.icon size={18} />
            </div>
            <div style={{ fontSize: 22, fontWeight: 800, marginTop: 8, color: "#134e4a" }}>{loading ? "..." : card.value}</div>
          </div>
        ))}
      </div>

      <div style={{ background: "white", borderRadius: 14, padding: 16, border: "1px solid #e5e7eb", marginBottom: 20 }}>
        <div style={{ display: "flex", justifyContent: "space-between", marginBottom: 12 }}>
          <strong>Tren Penjualan</strong>
          <select value={period} onChange={(e) => setPeriod(e.target.value as any)} style={{ borderRadius: 8, padding: "6px 8px" }}>
            <option value="daily">Harian</option>
            <option value="monthly">Bulanan</option>
            <option value="yearly">Tahunan</option>
          </select>
        </div>
        <div style={{ height: 280 }}>
          <ResponsiveContainer>
            <LineChart data={data?.trend || []}>
              <XAxis dataKey="date_label" />
              <YAxis />
              <Tooltip />
              <Line type="monotone" dataKey="omset" stroke="#0d9488" strokeWidth={2} />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </div>

      <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 16 }}>
        <div style={{ background: "white", borderRadius: 14, padding: 16, border: "1px solid #e5e7eb" }}>
          <strong>Paket Terlaris</strong>
          <div style={{ height: 240, marginTop: 8 }}>
            <ResponsiveContainer>
              <BarChart data={data?.top_products || []}>
                <XAxis dataKey="name" hide />
                <YAxis />
                <Tooltip />
                <Bar dataKey="total_qty" fill="#14b8a6" />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
        <div style={{ background: "white", borderRadius: 14, padding: 16, border: "1px solid #e5e7eb" }}>
          <strong>Pelanggan Teratas</strong>
          <div style={{ marginTop: 10 }}>
            {(data?.top_customers || []).map((c: any) => (
              <div key={c.phone} style={{ display: "flex", justifyContent: "space-between", padding: "8px 0", borderBottom: "1px solid #f3f4f6" }}>
                <span>{c.name}</span>
                <span>{rp(c.total_omset)}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
