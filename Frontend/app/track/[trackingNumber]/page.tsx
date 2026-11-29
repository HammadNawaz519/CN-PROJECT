import React from "react";
import TrackingPage from "./TrackingClient";

export function generateStaticParams() {
  return [{ trackingNumber: "demo" }];
}

export default function Page() {
  return <TrackingPage />;
}
