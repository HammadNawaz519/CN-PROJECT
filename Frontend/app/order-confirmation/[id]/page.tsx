import React from "react";
import OrderConfirmationPage from "./OrderConfirmationClient";

export function generateStaticParams() {
  return [{ id: "preview" }];
}

export default function Page({ params }: { params: { id: string } }) {
  return <OrderConfirmationPage params={params} />;
}
