import React from "react";
import { createFileRoute } from "@tanstack/react-router";
import { SiteLayout } from "@/layouts/SiteLayout";
import { PricingPlansSection } from "@/components/hs/PricingPlansSection";

function Pricing() {
  return (
    <SiteLayout>
      <PricingPlansSection />
    </SiteLayout>
  );
}

export const Route = createFileRoute("/pricing")({
  head: () => ({
    meta: [
      { title: "Pricing — Hour Stay" },
      {
        name: "description",
        content: "Transparent, flexible subscription plans for Indian hotels, heritage havelis, and resorts."
      }
    ]
  }),
  component: Pricing
});
