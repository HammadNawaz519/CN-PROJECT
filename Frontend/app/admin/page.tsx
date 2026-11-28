"use client";

import React, { useEffect, useState } from "react";
import Link from "next/link";
import {
  DollarSign,
  ShoppingBag,
  Users,
  AlertTriangle,
  ArrowRight,
  TrendingUp,
  Clock,
  CheckCircle2,
  Truck,
  RotateCcw,
  Loader2,
  Package,
  Plus,
  Tag,
} from "lucide-react";
import AdminHeader from "@/components/admin/AdminHeader";
import { formatPrice } from "@/lib/utils";
import { TAX_RATES } from "@/lib/finance/rates";

export default function AdminDashboardPage() {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchMetrics = async () => {
    try {
      const res = await fetch("/api/admin/metrics");
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchMetrics();
  }, []);

  const metrics = data?.metrics || {
    totalRevenue: 0,
    totalOrders: 0,
    pendingOrders: 0,
    processingOrders: 0,
    shippedOrders: 0,
    deliveredOrders: 0,
    cancelledOrders: 0,
    totalCustomers: 0,
    totalProducts: 0,
    lowStockCount: 0,
    outOfStockCount: 0,
  };
  const pipeline = data?.pipeline || {
    pending: 0,
    processing: 0,
    shipped: 0,
    delivered: 0,
    cancelled: 0,
  };
  const recentOrders = data?.recentOrders || [];
  const lowStockProducts = data?.lowStockProducts || [];
  const finance = data?.finance || {
    totalCollected: 0,
    totalRevenue: 0,
    totalRefunds: 0,
    totalDeductions: 0,
    provisional: false,
    byMethod: [
      { method: "cod", collected: 0, deductions: 0, net: 0 },
      { method: "bank", collected: 0, deductions: 0, net: 0 },
      { method: "card", collected: 0, deductions: 0, net: 0 },
    ],
    cod: {
      grossSales: 0,
      deliveredGross: 0,
      pendingSettlement: 0,
      settledGross: 0,
      deductions: 0,
      refunds: 0,
      netRevenue: 0,
      estimatedTaxWithholding: 0,
    },
  };
  const revenueTrend = Array.isArray(data?.revenueTrend) ? data.revenueTrend : [];
  const maxTrendRevenue = Math.max(1, ...revenueTrend.map((point: any) => Number(point.revenue) || 0));
  const bankFinance = (finance.byMethod || []).find((method: any) => method.method === "bank") || {
    collected: 0,
    deductions: 0,
    net: 0,
  };

  return (
    <div className="flex-1 flex flex-col">
      <AdminHeader
        title="Dashboard Overview"
        subtitle="Real-time E-commerce Operations"
      />

      <main className="flex-1 p-4 lg:p-6 max-w-[1720px] w-full mx-auto space-y-6">
        {/* KPI Cards — order: Total Collected · Registered Clients · Inventory
            Alerts · Total Revenue (rightmost). "Total Collected" replaces the
            old "Total Orders" card; "Total Revenue" is now NET money retained
            after confirmed deductions and successful refunds. */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {/* Total Collected (actual money received, minus successful refunds) */}
          <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-[#495464]/70 font-medium">
                Total Collected
              </span>
              <div className="p-2 bg-emerald-50 text-emerald-800 border border-emerald-200">
                <DollarSign className="w-4 h-4" />
              </div>
            </div>
            <p className="font-serif text-xl lg:text-2xl font-medium text-[#495464] mt-2.5">
              {formatPrice(finance.totalCollected || 0)}
            </p>
            <div className="flex items-center gap-1.5 text-[11px] text-emerald-700 font-medium mt-2">
              <TrendingUp className="w-3.5 h-3.5" />
              <span>Actual money received (net of refunds)</span>
            </div>
          </div>

          {/* Registered Clients (kept) */}
          <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-[#495464]/70 font-medium">
                Registered Clients
              </span>
              <div className="p-2 bg-[#E8E8E8] text-[#495464]">
                <Users className="w-4 h-4" />
              </div>
            </div>
            <p className="font-serif text-xl lg:text-2xl font-medium text-[#495464] mt-2.5">
              {metrics.totalCustomers || 0}
            </p>
            <p className="text-[11px] text-[#495464]/70 mt-2">Verified customer accounts</p>
          </div>

          {/* Inventory Alerts (kept) */}
          <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-[#495464]/70 font-medium">
                Inventory Alerts
              </span>
              <div className="p-2 bg-amber-50 text-amber-800 border border-amber-200">
                <AlertTriangle className="w-4 h-4" />
              </div>
            </div>
            <p className="font-serif text-xl lg:text-2xl font-medium text-[#495464] mt-2.5">
              {metrics.lowStockCount + metrics.outOfStockCount} SKUs
            </p>
            <p className="text-[11px] text-amber-800 mt-2 font-medium">
              {metrics.lowStockCount} low stock • {metrics.outOfStockCount} out of stock
            </p>
          </div>

          {/* Total Revenue — NET after confirmed deductions & successful refunds
              (rightmost). Shows a "provisional" note when some deductions are
              still pending reconciliation. */}
          <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-4 shadow-xs">
            <div className="flex items-center justify-between">
              <span className="text-xs uppercase tracking-widest text-[#495464]/70 font-medium">
                Total Revenue
              </span>
              <div className="p-2 bg-[#E8E8E8] text-[#495464]">
                <TrendingUp className="w-4 h-4" />
              </div>
            </div>
            <p className="font-serif text-xl lg:text-2xl font-medium text-[#495464] mt-2.5">
              {formatPrice(finance.totalRevenue || 0)}
            </p>
            <div
              className={`flex items-center gap-1.5 text-[11px] font-medium mt-2 ${
                finance.provisional ? "text-amber-700" : "text-emerald-700"
              }`}
            >
              <TrendingUp className="w-3.5 h-3.5" />
              <span>
                {finance.provisional
                  ? "Provisional — some deductions pending"
                  : "Net retained after deductions"}
              </span>
            </div>
          </div>
        </div>

        {/* Payment Overview — three method columns; figures reconcile exactly
            with the Total Collected / Total Revenue cards above (same shared
            server-side calculation). Placed directly above the pipeline. */}
        <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-5">
          <div className="border-b border-[#BBBFCA]/30 pb-3">
            <h2 className="font-serif text-xl font-medium text-[#495464]">Payment Overview</h2>
            <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
              Collected · Deductions · Net by Payment Method
            </p>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {(finance.byMethod || []).map((m: any) => (
              <div key={m.method} className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-4 space-y-2.5">
                <span className="text-[11px] uppercase tracking-widest font-semibold text-[#495464] block">
                  {m.method === "cod" ? "COD" : m.method === "bank" ? "BANK" : "CARD"}
                </span>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#495464]/70">Total Collected</span>
                  <span className="font-mono font-medium text-[#495464]">{formatPrice(m.collected)}</span>
                </div>
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[#495464]/70">Total Deductions</span>
                  <span className="font-mono font-medium text-[#495464]">{formatPrice(m.deductions)}</span>
                </div>
                <div className="flex items-center justify-between text-xs pt-1.5 border-t border-[#BBBFCA]/30">
                  <span className="text-[#495464]/70">Net After Deductions</span>
                  <span className="font-mono font-semibold text-[#495464]">{formatPrice(m.net)}</span>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Approved financial layout: the revenue trend remains on the left,
            while COD and Bank/Raast settlement panels remain on the right. */}
        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,0.65fr)] gap-6">
          <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs">
            <div className="border-b border-[#BBBFCA]/30 pb-3">
              <h2 className="font-serif text-xl font-medium text-[#495464]">Revenue Trend</h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                Confirmed and fulfilled order value · last six months
              </p>
            </div>
            <div className="h-56 mt-6 flex items-end gap-3 sm:gap-5">
              {revenueTrend.length > 0 ? revenueTrend.map((point: any) => {
                const height = Math.max(8, Math.round(((Number(point.revenue) || 0) / maxTrendRevenue) * 100));
                return (
                  <div key={point.month} className="flex-1 h-full flex flex-col justify-end items-center gap-2">
                    <span className="text-[10px] text-[#495464]/70 font-mono">
                      {formatPrice(Number(point.revenue) || 0)}
                    </span>
                    <div className="w-full max-w-14 bg-[#495464] rounded-t-sm" style={{ height: `${height}%` }} />
                    <span className="text-[10px] text-[#495464]/60">{point.month}</span>
                  </div>
                );
              }) : (
                <p className="w-full text-center text-xs text-[#495464]/60 self-center">No confirmed revenue data yet.</p>
              )}
            </div>
          </div>

          <div className="space-y-6">
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-5 shadow-xs">
              <h2 className="font-serif text-lg font-medium text-[#495464]">COD Settlement</h2>
              <p className="text-[10px] text-[#495464]/60 uppercase tracking-widest mt-0.5">PostEx reconciliation</p>
              <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
                <div><span className="text-[#495464]/60">Delivered</span><strong className="block mt-1">{formatPrice(finance.cod.deliveredGross || 0)}</strong></div>
                <div><span className="text-[#495464]/60">Pending</span><strong className="block mt-1 text-amber-700">{formatPrice(finance.cod.pendingSettlement || 0)}</strong></div>
                <div><span className="text-[#495464]/60">Deductions</span><strong className="block mt-1 text-rose-700">-{formatPrice(finance.cod.deductions || 0)}</strong></div>
                <div><span className="text-[#495464]/60">Net settled</span><strong className="block mt-1 text-emerald-700">{formatPrice(finance.cod.netRevenue || 0)}</strong></div>
              </div>
            </div>
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-5 shadow-xs">
              <h2 className="font-serif text-lg font-medium text-[#495464]">Bank / Raast Settlement</h2>
              <p className="text-[10px] text-[#495464]/60 uppercase tracking-widest mt-0.5">Verified payments and refunds</p>
              <div className="grid grid-cols-2 gap-3 mt-4 text-xs">
                <div><span className="text-[#495464]/60">Collected</span><strong className="block mt-1">{formatPrice(bankFinance.collected || 0)}</strong></div>
                <div><span className="text-[#495464]/60">Deductions</span><strong className="block mt-1 text-rose-700">-{formatPrice(bankFinance.deductions || 0)}</strong></div>
                <div className="col-span-2 border-t border-[#BBBFCA]/30 pt-2"><span className="text-[#495464]/60">Net retained</span><strong className="block mt-1 text-emerald-700">{formatPrice(bankFinance.net || 0)}</strong></div>
              </div>
            </div>
          </div>
        </div>

        {/* Order Lifecycle Pipeline */}
        <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-6">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-[#BBBFCA]/30 pb-4">
            <div>
              <h2 className="font-serif text-xl font-medium text-[#495464]">
                Order Fulfillment Pipeline
              </h2>
              <p className="text-xs text-[#495464]/60 uppercase tracking-widest mt-0.5">
                Real-time Status Tracking Across Warehouse
              </p>
            </div>
            <Link
              href="/admin/orders"
              className="text-xs uppercase tracking-widest text-[#495464] font-semibold hover:underline inline-flex items-center gap-1"
            >
              <span>Manage All Orders</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </Link>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
            {/* Confirmed / Pending */}
            <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-4 text-center">
              <div className="w-8 h-8 rounded-full bg-blue-100 text-blue-800 mx-auto flex items-center justify-center mb-2">
                <Clock className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/70 font-semibold block">
                Pending / Confirmed
              </span>
              <span className="font-serif text-2xl font-semibold text-[#495464] block mt-1">
                {pipeline.pending || 0}
              </span>
            </div>

            {/* Processing */}
            <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-4 text-center">
              <div className="w-8 h-8 rounded-full bg-amber-100 text-amber-800 mx-auto flex items-center justify-center mb-2">
                <Package className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/70 font-semibold block">
                Atelier Prep
              </span>
              <span className="font-serif text-2xl font-semibold text-[#495464] block mt-1">
                {pipeline.processing || 0}
              </span>
            </div>

            {/* Shipped */}
            <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-4 text-center">
              <div className="w-8 h-8 rounded-full bg-indigo-100 text-indigo-800 mx-auto flex items-center justify-center mb-2">
                <Truck className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/70 font-semibold block">
                Dispatched / Transit
              </span>
              <span className="font-serif text-2xl font-semibold text-[#495464] block mt-1">
                {pipeline.shipped || 0}
              </span>
            </div>

            {/* Delivered */}
            <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-4 text-center">
              <div className="w-8 h-8 rounded-full bg-emerald-100 text-emerald-800 mx-auto flex items-center justify-center mb-2">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/70 font-semibold block">
                Delivered
              </span>
              <span className="font-serif text-2xl font-semibold text-[#495464] block mt-1">
                {pipeline.delivered || 0}
              </span>
            </div>

            {/* Cancelled */}
            <div className="bg-[#E8E8E8]/50 border border-[#BBBFCA]/40 p-4 text-center col-span-2 md:col-span-1">
              <div className="w-8 h-8 rounded-full bg-red-100 text-red-800 mx-auto flex items-center justify-center mb-2">
                <RotateCcw className="w-4 h-4" />
              </div>
              <span className="text-[10px] uppercase tracking-widest text-[#495464]/70 font-semibold block">
                Cancelled / Returned
              </span>
              <span className="font-serif text-2xl font-semibold text-[#495464] block mt-1">
                {pipeline.cancelled || 0}
              </span>
            </div>
          </div>
        </div>

        {/* 2-Column Section: Recent Orders + Quick Actions & Inventory */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8">
          {/* Recent Orders (8 Cols) */}
          <div className="lg:col-span-8 bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 lg:p-8 shadow-xs space-y-6">
            <div className="flex items-center justify-between border-b border-[#BBBFCA]/30 pb-4">
              <h3 className="font-serif text-xl font-medium text-[#495464]">Recent Orders</h3>
              <Link
                href="/admin/orders"
                className="text-xs uppercase tracking-wider text-[#495464]/80 hover:text-[#495464] underline"
              >
                View all ({metrics.totalOrders || 0})
              </Link>
            </div>

            {recentOrders.length === 0 ? (
              <div className="text-center py-12 text-xs text-[#495464]/60 uppercase tracking-widest">
                No orders recorded yet.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs tracking-wider">
                  <thead>
                    <tr className="border-b border-[#BBBFCA]/30 text-[#495464]/60 uppercase text-[10px]">
                      <th className="pb-3 font-semibold">Order</th>
                      <th className="pb-3 font-semibold">Customer</th>
                      <th className="pb-3 font-semibold">Total</th>
                      <th className="pb-3 font-semibold">Status</th>
                      <th className="pb-3 font-semibold text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#BBBFCA]/20">
                    {recentOrders.map((ord: any) => (
                      <tr key={ord.id} className="hover:bg-[#E8E8E8]/40 transition-colors">
                        <td className="py-3.5 font-medium text-[#495464]">
                          {ord.orderNumber}
                        </td>
                        <td className="py-3.5 text-[#495464]/80">
                          {ord.shippingAddress.firstName} {ord.shippingAddress.lastName}
                        </td>
                        <td className="py-3.5 font-semibold text-[#495464]">
                          {formatPrice(ord.total)}
                        </td>
                        <td className="py-3.5">
                          <span
                            className={`inline-block px-2 py-0.5 text-[9px] uppercase font-semibold tracking-wider ${
                              ord.status === "DELIVERED"
                                ? "bg-emerald-100 text-emerald-800"
                                : ord.status === "SHIPPED"
                                ? "bg-indigo-100 text-indigo-800"
                                : ord.status === "PROCESSING"
                                ? "bg-amber-100 text-amber-800"
                                : ord.status === "CANCELLED"
                                ? "bg-red-100 text-red-800"
                                : "bg-gray-200 text-[#495464]"
                            }`}
                          >
                            {ord.status}
                          </span>
                        </td>
                        <td className="py-3.5 text-right">
                          <Link
                            href={`/admin/orders?highlight=${ord.id}`}
                            className="text-xs uppercase tracking-widest text-[#495464] font-semibold hover:underline"
                          >
                            Details →
                          </Link>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Right Column: Quick Operations & Low Stock (4 Cols) */}
          <div className="lg:col-span-4 space-y-6">
            {/* Quick Actions */}
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 shadow-xs space-y-4">
              <h3 className="font-serif text-lg font-medium text-[#495464] border-b border-[#BBBFCA]/30 pb-3">
                Quick Actions
              </h3>
              <div className="grid grid-cols-2 gap-3">
                <Link
                  href="/admin/products"
                  className="flex flex-col items-center justify-center p-3.5 bg-[#E8E8E8] border border-[#BBBFCA]/40 hover:bg-[#495464] hover:text-[#F4F4F2] transition-colors text-center group"
                >
                  <Plus className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] uppercase tracking-wider font-medium">Add Product</span>
                </Link>
                <Link
                  href="/admin/orders?status=PENDING"
                  className="flex flex-col items-center justify-center p-3.5 bg-[#E8E8E8] border border-[#BBBFCA]/40 hover:bg-[#495464] hover:text-[#F4F4F2] transition-colors text-center group"
                >
                  <ShoppingBag className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] uppercase tracking-wider font-medium">Pending Orders</span>
                </Link>
                <Link
                  href="/admin/discounts"
                  className="flex flex-col items-center justify-center p-3.5 bg-[#E8E8E8] border border-[#BBBFCA]/40 hover:bg-[#495464] hover:text-[#F4F4F2] transition-colors text-center group"
                >
                  <Tag className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] uppercase tracking-wider font-medium">Add Coupon</span>
                </Link>
                <Link
                  href="/admin/analytics"
                  className="flex flex-col items-center justify-center p-3.5 bg-[#E8E8E8] border border-[#BBBFCA]/40 hover:bg-[#495464] hover:text-[#F4F4F2] transition-colors text-center group"
                >
                  <TrendingUp className="w-4 h-4 mb-1 group-hover:scale-110 transition-transform" />
                  <span className="text-[11px] uppercase tracking-wider font-medium">Analytics</span>
                </Link>
              </div>
            </div>

            {/* Low Stock Alerts */}
            <div className="bg-[#F4F4F2] border border-[#BBBFCA]/40 p-6 shadow-xs space-y-4">
              <div className="flex items-center justify-between border-b border-[#BBBFCA]/30 pb-3">
                <h3 className="font-serif text-lg font-medium text-[#495464]">Inventory Watch</h3>
                <Link
                  href="/admin/inventory"
                  className="text-xs uppercase tracking-wider text-[#495464]/80 hover:text-[#495464] underline"
                >
                  Manage
                </Link>
              </div>

              {lowStockProducts.length === 0 ? (
                <p className="text-xs text-emerald-800 font-medium tracking-wide">
                  ✓ All products have healthy inventory levels.
                </p>
              ) : (
                <div className="space-y-3">
                  {lowStockProducts.map((p: any) => (
                    <div
                      key={p.id}
                      className="flex items-center justify-between text-xs p-2 bg-[#E8E8E8]/50 border border-[#BBBFCA]/30"
                    >
                      <div className="min-w-0 pr-2">
                        <p className="font-medium text-[#495464] truncate">{p.name}</p>
                        <p className="text-[10px] text-[#495464]/60">{p.categoryLabel}</p>
                      </div>
                      <span className="px-2 py-0.5 bg-amber-100 text-amber-800 text-[10px] font-semibold whitespace-nowrap">
                        {p.stockCount} left
                      </span>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
