import React from "react";
import { Link } from "@tanstack/react-router";
import retreatKerala from "@/assets/retreat_kerala.png";
import { Logo } from "@/layouts/Logo";
import { BedDouble, CalendarCheck, BarChart3, ArrowLeft } from "lucide-react";

export function AuthLayout({
  image = retreatKerala,
  badge = "HOSPITALITY EXPERIENCE",
  description = "Indulge in premium boutique hospitality. Manage your property, bookings and operations in one workspace.",
  children
}) {
  return (
    <main className="relative min-h-screen w-full font-ui overflow-hidden bg-white flex flex-col lg:flex-row">
      {/* Left Side: Full-Bleed Boutique Property Visual & Brand Messaging */}
      <div className="relative hidden lg:flex lg:w-[56%] xl:w-[58%] min-h-screen flex-col justify-between p-12 xl:p-16 text-white overflow-hidden bg-[#0A192F]">
        {/* Background Image */}
        <div
          className="absolute inset-0 bg-cover bg-center scale-105"
          style={{ backgroundImage: `url(${image})` }}
        />
        {/* Left-to-Right Navy Gradient Overlay */}
        <div className="absolute inset-0 bg-gradient-to-r from-[#071422]/90 via-[#0A192F]/70 to-[#0A192F]/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-[#071422]/80 via-transparent to-[#071422]/30" />

        {/* Top Logo */}
        <div className="relative z-10">
          <Logo to="/" tone="light" />
        </div>

        {/* Center Hero Copy */}
        <div className="relative z-10 max-w-lg space-y-5 my-auto py-8 text-left">
          <span className="inline-flex items-center text-[11px] font-bold uppercase tracking-[0.22em] text-[#F5C06A] bg-[#071422]/55 backdrop-blur-sm px-4 py-1.5 rounded-full border border-[#F5C06A]/45">
            {badge}
          </span>
          <h1 className="font-display text-5xl xl:text-[56px] font-extrabold tracking-tight text-white leading-[1.12]">
            <span className="block">Welcome to</span>
            <span className="block text-[#F5C06A] mt-1">Hour Stay</span>
          </h1>
          <div className="h-[3px] w-14 bg-[#F5C06A] rounded-full" />
          <p className="text-sm xl:text-[15px] text-slate-200/90 leading-relaxed font-normal max-w-md">
            {description}
          </p>
        </div>

        {/* Bottom 3 Feature Highlights */}
        <div className="relative z-10 flex items-center gap-6 pt-4">
          <div className="flex flex-col gap-2 pr-6 border-r border-white/15">
            <span className="grid size-8 place-items-center rounded-full border border-[#F5C06A]/50 bg-[#071422]/50 text-[#F5C06A]">
              <BedDouble className="size-4" />
            </span>
            <p className="text-xs font-medium text-slate-200 leading-snug">
              Property
              <br />
              Management
            </p>
          </div>
          <div className="flex flex-col gap-2 pr-6 border-r border-white/15">
            <span className="grid size-8 place-items-center rounded-full border border-[#F5C06A]/50 bg-[#071422]/50 text-[#F5C06A]">
              <CalendarCheck className="size-4" />
            </span>
            <p className="text-xs font-medium text-slate-200 leading-snug">
              Flexible
              <br />
              Bookings
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <span className="grid size-8 place-items-center rounded-full border border-[#F5C06A]/50 bg-[#071422]/50 text-[#F5C06A]">
              <BarChart3 className="size-4" />
            </span>
            <p className="text-xs font-medium text-slate-200 leading-snug">
              Real-time
              <br />
              Insights
            </p>
          </div>
        </div>

        {/* Curved S-Wave Divider into Right White Panel */}
        <svg
          className="pointer-events-none absolute top-0 right-0 h-full w-24 xl:w-28 z-20"
          viewBox="0 0 120 1000"
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {/* Warm gold wave accent edge */}
          <path
            d="M88,0 C30,240 110,460 55,720 C22,870 42,950 56,1000 L120,1000 L120,0 Z"
            fill="#F5C06A"
            fillOpacity="0.65"
          />
          {/* Clean white wave fill */}
          <path
            d="M98,0 C42,240 120,460 66,720 C34,870 54,950 68,1000 L120,1000 L120,0 Z"
            fill="#FFFFFF"
          />
        </svg>
      </div>

      {/* Right Side: Clean White Form Panel */}
      <div className="relative flex-1 min-h-screen bg-white flex flex-col justify-center items-center px-6 py-10 sm:px-10">
        {/* Top-left Back to Home Link */}
        <Link
          to="/"
          className="absolute top-6 left-6 lg:left-10 z-20 inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-white/90 px-3.5 py-1.5 text-xs font-semibold text-slate-600 shadow-xs transition-all hover:border-slate-300 hover:bg-slate-50 hover:text-[#0D1B2A]"
        >
          <ArrowLeft className="size-3.5" />
          Back to Home
        </Link>
        {/* Subtle decorative warm corner wash */}
        <div
          className="pointer-events-none absolute -top-24 -right-24 size-72 rounded-full opacity-40"
          style={{
            background: "radial-gradient(circle, rgba(245,192,106,0.22) 0%, transparent 70%)",
          }}
        />
        <div
          className="pointer-events-none absolute -bottom-24 -right-16 size-72 rounded-full opacity-35"
          style={{
            background: "radial-gradient(circle, rgba(245,192,106,0.18) 0%, transparent 70%)",
          }}
        />

        <div className="relative z-10 w-full max-w-[400px] animate-fade-up">
          {children}
        </div>
      </div>
    </main>
  );
}
