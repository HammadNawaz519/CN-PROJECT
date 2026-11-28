import React from "react";
import TrackingPage from "./TrackingClient";

export function generateStaticParams() {
  return [{ trackingNumber: "demo" }];
}

export default function Page({ params }: { params: { trackingNumber: string } }) {
  return <TrackingPage params={params} />;
}
