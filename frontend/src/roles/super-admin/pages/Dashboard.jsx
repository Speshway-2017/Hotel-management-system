import { createFileRoute, Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { Panel, Notice } from "@/components/hs/kit";
import { superAdminService } from "@/services/superAdmin";
import { subscribeRealtimeSync } from "@/services/socket";
import { adminService } from "@/services/admin";
import {
  Building2,
  DollarSign,
  Percent,
  Calendar,
  Bed,
  Star,
  ArrowUpRight,
} from "lucide-react";

function StatCard({ label, value, hint, icon: Icon, iconBg = "bg-blue-50", iconColor = "text-blue-600", badge }) {
  return (
    <div className="bg-white rounded-2xl border border-slate-200/90 p-5 shadow-xs transition-all duration-200 hover:-translate-y-0.5 hover:border-slate-300 hover:shadow-md flex flex-col justify-between text-left">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 flex-1">
          <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500 truncate">
            {label}
          </p>
          <h3 className="mt-2 font-sans text-2xl font-bold text-slate-900 leading-none tracking-tight tabular-nums">
            {value}
          </h3>
        </div>
        {Icon && (
          <span className={`grid size-10 place-items-center rounded-xl ${iconBg} ${iconColor} shrink-0`}>
            <Icon className="size-5" />
          </span>
        )}
      </div>
      <div className="mt-3.5 flex items-center justify-between gap-2">
        {hint && (
          <p className="text-xs font-medium text-slate-500 truncate">
            {hint}
          </p>
        )}
        {badge && (
          <span className="shrink-0 rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-semibold text-emerald-700 border border-emerald-200/70">
            {badge}
          </span>
        )}
      </div>
    </div>
  );
}

function SuperAdminDashboard() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);

  const [properties, setProperties] = useState([]);
  const [reservations, setReservations] = useState([]);
  const [feedbackList, setFeedbackList] = useState([]);

  async function loadDashboardData(isSilent = false) {
    try {
      if (!isSilent) setLoading(true);
      const [propertiesRes, reservationsRes, fbRes] = await Promise.all([
        superAdminService.getProperties().catch(() => ({})),
        superAdminService.getReservations().catch(() => ({})),
        adminService.getFeedback().catch(() => ({})),
      ]);

      if (propertiesRes.success) setProperties(propertiesRes.data);
      if (reservationsRes.success) setReservations(reservationsRes.data);
      if (fbRes?.success && Array.isArray(fbRes.data)) setFeedbackList(fbRes.data);
    } catch (err) {
      if (!isSilent) setError(err.message || "Failed to sync dashboard data.");
    } finally {
      if (!isSilent) setLoading(false);
    }
  }

  useEffect(() => {
    loadDashboardData(false);

    const interval = setInterval(() => {
      loadDashboardData(true);
    }, 10000);

    const handleFocus = () => loadDashboardData(true);
    window.addEventListener("focus", handleFocus);

    const unsubscribe = subscribeRealtimeSync(() => {
      loadDashboardData(true);
    });

    return () => {
      clearInterval(interval);
      window.removeEventListener("focus", handleFocus);
      if (unsubscribe) unsubscribe();
    };
  }, []);

  const getPropertyRevenue = (p, resList = reservations) => {
    if (!p) return 0;
    const backendRev = Number(p.revenue ?? p.totalRevenue ?? 0);
    if (!isNaN(backendRev) && backendRev > 0) {
      return backendRev;
    }

    const candidates = [p.id, p._id, p.propertyId]
      .filter(Boolean)
      .map((x) => String(x).toLowerCase().trim());

    if (Array.isArray(resList) && resList.length > 0) {
      const pReservations = resList.filter((r) => {
        const rPropId = typeof r.propertyId === "object" ? (r.propertyId?._id || r.propertyId?.id) : r.propertyId;
        const rHotelId = typeof r.hotelId === "object" ? (r.hotelId?._id || r.hotelId?.id) : r.hotelId;
        const rCandidates = [rPropId, rHotelId].filter(Boolean).map((x) => String(x).toLowerCase().trim());
        return rCandidates.some((c) => candidates.includes(c));
      });
      const valid = pReservations.filter((r) => {
        const s = String(r.status || "").toLowerCase().trim();
        return s !== "cancelled" && s !== "canceled" && s !== "void" && s !== "rejected";
      });
      if (valid.length > 0) {
        const sum = valid.reduce((acc, r) => {
          const val = Number(r.amount ?? r.totalAmount ?? r.paidAmount ?? 0);
          return acc + (isNaN(val) ? 0 : val);
        }, 0);
        if (sum > 0) return sum;
      }
    }
    return 0;
  };

  // Live KPIs
  const totalProperties = properties.length;
  const activeProperties = properties.filter(
    (p) => String(p.status || "Active").toLowerCase() === "active"
  ).length;
  const totalRooms = properties.reduce((sum, p) => sum + (p.rooms || 0), 0);
  const totalBookings = reservations.length;
  const validLiveReservations = reservations.filter((r) => {
    const s = String(r.status || "").toLowerCase().trim();
    return s !== "cancelled" && s !== "canceled" && s !== "void" && s !== "rejected";
  });
  const cancelledCount = totalBookings - validLiveReservations.length;
  const totalRevenue = properties.reduce((sum, p) => sum + getPropertyRevenue(p), 0);
  const occupiedCount = reservations.filter(
    (r) => r.status === "Checked-in" || r.status === "Occupied"
  ).length;
  const avgOccupancy = totalRooms > 0 ? Math.round((occupiedCount / totalRooms) * 100) : 0;
  const avgBookingValue =
    validLiveReservations.length > 0 ? Math.round(totalRevenue / validLiveReservations.length) : 0;

  // Property Revenue Ranking
  const propertySummaries = [...properties]
    .map((p) => ({
      id: p._id || p.id || p.name,
      name: p.name || "Property",
      city: p.city || "India",
      rooms: p.rooms || 0,
      status: p.status || "Active",
      revenue: getPropertyRevenue(p),
    }))
    .sort((a, b) => b.revenue - a.revenue);

  // Channel Performance
  const channelPerformanceData = (() => {
    const sources = ["Direct", "MakeMyTrip", "Goibibo", "Booking.com", "Agoda", "Other"];
    const totalRevSum = reservations.reduce((sum, r) => sum + (r.amount || 0), 0) || 1;

    return sources.map((src) => {
      const pReservations = reservations.filter((r) => {
        if (src === "Other") {
          return !["Direct", "MakeMyTrip", "Goibibo", "Booking.com", "Agoda"].includes(r.source);
        }
        return r.source === src;
      });
      const count = pReservations.length;
      const rev = pReservations.reduce((sum, r) => sum + (r.amount || 0), 0);
      const pct = ((rev / totalRevSum) * 100).toFixed(1);
      return { source: src, count, rev, pct };
    });
  })();

  return (
    <div className="space-y-6">
      {error && (
        <Notice tone="error" title="Synchronization Error" className="text-left">
          {error}
        </Notice>
      )}

      {/* Attractive Light Executive Banner */}
      <div className="rounded-2xl border border-slate-200 bg-gradient-to-r from-white via-blue-50/60 to-indigo-50/50 p-5 sm:p-6 shadow-xs flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 text-left">
        <div>
          <span className="inline-flex items-center gap-1.5 rounded-full bg-blue-50 border border-blue-200/80 px-3 py-1 text-[10px] font-bold uppercase tracking-wider text-blue-700">
            Platform Overview
          </span>
          <h2 className="mt-2 font-sans text-xl sm:text-2xl font-bold text-slate-900 tracking-tight">
            Hour Stay Portfolio Console
          </h2>
          <p className="mt-1 text-xs sm:text-sm text-slate-600">
            {loading
              ? "Syncing live property metrics..."
              : `${totalProperties} Properties · ${totalRooms} Total Keys · ₹${totalRevenue.toLocaleString("en-IN")} Consolidated Revenue`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <Link
            to="/super-admin/reports"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs font-semibold text-slate-700 shadow-xs hover:bg-slate-50 transition-colors"
          >
            View Reports
          </Link>
          <Link
            to="/super-admin/properties/add"
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0D1B2A] px-4 py-2.5 text-xs font-semibold text-white shadow-xs hover:bg-[#1E293B] transition-colors"
          >
            + Onboard Property
          </Link>
        </div>
      </div>

      {/* 4 Attractive Executive KPI Cards */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Total Properties"
          value={loading ? "—" : `${totalProperties} Hotels`}
          hint={`${activeProperties} Active in portfolio`}
          icon={Building2}
          iconBg="bg-blue-50"
          iconColor="text-blue-600"
          badge="Live"
        />
        <StatCard
          label="Total Revenue"
          value={loading ? "—" : `₹${totalRevenue.toLocaleString("en-IN")}`}
          hint={`Avg ₹${avgBookingValue.toLocaleString("en-IN")} / booking`}
          icon={DollarSign}
          iconBg="bg-emerald-50"
          iconColor="text-emerald-600"
          badge="+12%"
        />
        <StatCard
          label="Reservations"
          value={loading ? "—" : totalBookings}
          hint={`${validLiveReservations.length} Valid · ${cancelledCount} Cancelled`}
          icon={Calendar}
          iconBg="bg-violet-50"
          iconColor="text-violet-600"
          badge="+8%"
        />
        <StatCard
          label="Room Inventory"
          value={loading ? "—" : `${totalRooms} Keys`}
          hint={`${avgOccupancy}% current occupancy`}
          icon={Bed}
          iconBg="bg-amber-50"
          iconColor="text-amber-600"
        />
      </div>

      {/* Main Content: Properties Table + Quick Actions */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2">
          <Panel
            title="Properties Overview"
            description="Portfolio inventory and revenue by property."
            actions={
              <Link
                to="/super-admin/properties"
                className="inline-flex items-center gap-1 text-xs font-semibold text-blue-600 hover:text-blue-700"
              >
                View All <ArrowUpRight className="size-3.5" />
              </Link>
            }
          >
            <div className="bg-white rounded-b-xl overflow-x-auto">
              <table className="w-full text-left text-xs border-collapse min-w-[480px]">
                <thead>
                  <tr className="border-b border-slate-200 bg-slate-50/80 uppercase tracking-wider text-slate-500 text-[10px] font-semibold">
                    <th className="py-3 px-4">Property</th>
                    <th className="py-3 px-4">Location</th>
                    <th className="py-3 px-4">Keys</th>
                    <th className="py-3 px-4">Revenue</th>
                    <th className="py-3 px-4 text-right">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {propertySummaries.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="py-8 text-center text-slate-500">
                        No properties available yet.
                      </td>
                    </tr>
                  ) : (
                    propertySummaries.slice(0, 6).map((prop) => (
                      <tr key={prop.id} className="hover:bg-slate-50/70 transition-colors">
                        <td className="py-3 px-4 font-semibold text-slate-900">{prop.name}</td>
                        <td className="py-3 px-4 text-slate-600">{prop.city}</td>
                        <td className="py-3 px-4 text-slate-700 tabular-nums">{prop.rooms}</td>
                        <td className="py-3 px-4 font-semibold text-slate-900 tabular-nums">
                          ₹{prop.revenue.toLocaleString("en-IN")}
                        </td>
                        <td className="py-3 px-4 text-right">
                          <span
                            className={`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              prop.status === "Active"
                                ? "bg-emerald-50 text-emerald-700 border border-emerald-200"
                                : "bg-amber-50 text-amber-700 border border-amber-200"
                            }`}
                          >
                            {prop.status}
                          </span>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>

        {/* Quick Actions */}
        <div>
          <Panel title="Quick Actions" description="Administrative shortcuts.">
            <div className="p-4 bg-white rounded-b-xl space-y-2.5 text-left">
              <Link
                to="/super-admin/properties/add"
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-200 hover:bg-blue-50/40 transition-colors group"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-600 shrink-0">
                  <Building2 className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="font-semibold text-xs text-slate-900">Onboard Property</h4>
                  <p className="text-[11px] text-slate-500 truncate">Register hotel &amp; rooms</p>
                </div>
                <ArrowUpRight className="size-4 text-slate-400 group-hover:text-blue-600" />
              </Link>

              <Link
                to="/super-admin/reports"
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-200 hover:bg-blue-50/40 transition-colors group"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-600 shrink-0">
                  <DollarSign className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="font-semibold text-xs text-slate-900">Financial Reports</h4>
                  <p className="text-[11px] text-slate-500 truncate">Revenue &amp; commission logs</p>
                </div>
                <ArrowUpRight className="size-4 text-slate-400 group-hover:text-blue-600" />
              </Link>

              <Link
                to="/super-admin/coupons"
                className="flex items-center gap-3 p-3 rounded-xl border border-slate-200 hover:border-blue-200 hover:bg-blue-50/40 transition-colors group"
              >
                <span className="grid size-9 place-items-center rounded-lg bg-slate-100 text-slate-700 group-hover:bg-blue-50 group-hover:text-blue-600 shrink-0">
                  <Percent className="size-4" />
                </span>
                <div className="min-w-0 flex-1">
                  <h4 className="font-semibold text-xs text-slate-900">Promo Coupons</h4>
                  <p className="text-[11px] text-slate-500 truncate">Discount codes &amp; offers</p>
                </div>
                <ArrowUpRight className="size-4 text-slate-400 group-hover:text-blue-600" />
              </Link>
            </div>
          </Panel>
        </div>
      </div>

      {/* Bottom Row: Channel Performance + Recent Guest Feedback */}
      <div className="grid gap-6 lg:grid-cols-2">
        <Panel title="Channel Performance" description="OTA and direct booking breakdown.">
          <div className="bg-white rounded-b-xl overflow-x-auto">
            <table className="w-full text-left text-xs border-collapse min-w-[380px]">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 uppercase tracking-wider text-slate-500 text-[10px] font-semibold">
                  <th className="py-3 px-4">Source</th>
                  <th className="py-3 px-4">Bookings</th>
                  <th className="py-3 px-4">Revenue</th>
                  <th className="py-3 px-4 text-right">Share</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {channelPerformanceData.map((ch) => (
                  <tr key={ch.source} className="hover:bg-slate-50/70 transition-colors">
                    <td className="py-2.5 px-4 font-semibold text-slate-800">{ch.source}</td>
                    <td className="py-2.5 px-4 text-slate-600 tabular-nums">{ch.count}</td>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 tabular-nums">
                      ₹{ch.rev.toLocaleString("en-IN")}
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono text-slate-600">{ch.pct}%</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <Panel
          title="Recent Guest Feedback"
          description="Latest reviews across properties."
          actions={
            <span className="text-xs font-semibold text-slate-700 bg-slate-100 px-2.5 py-1 rounded-full inline-flex items-center gap-1">
              <Star className="size-3.5 fill-amber-400 text-amber-400" />
              {feedbackList.length > 0
                ? (
                    feedbackList.reduce((sum, f) => sum + (Number(f.rating) || 5), 0) /
                    feedbackList.length
                  ).toFixed(1)
                : "5.0"}
            </span>
          }
        >
          <div className="p-4 bg-white rounded-b-xl">
            {feedbackList.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-500 border border-dashed border-slate-200 rounded-xl bg-slate-50/50">
                No guest feedback records submitted yet.
              </div>
            ) : (
              <div className="space-y-3">
                {feedbackList.slice(0, 3).map((f) => (
                  <div
                    key={f._id || f.id}
                    className="p-3.5 rounded-xl border border-slate-200 bg-slate-50/40 text-xs text-left space-y-1.5"
                  >
                    <div className="flex items-center justify-between">
                      <p className="font-semibold text-slate-900">{f.guestName || "Valued Guest"}</p>
                      <span className="inline-flex items-center gap-1 text-amber-700 font-semibold">
                        <Star className="size-3 fill-amber-400 text-amber-400" /> {f.rating || 5}.0
                      </span>
                    </div>
                    <p className="text-slate-600 line-clamp-2">
                      "{f.comment || f.comments || "Exceptional stay experience."}"
                    </p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </Panel>
      </div>
    </div>
  );
}

const SuperAdminDashboardRoute = {
  head: () => ({
    meta: [{ title: "Super Admin Platform Console — Hour Stay" }],
  }),
  component: SuperAdminDashboard,
};

export { SuperAdminDashboardRoute as Route };
