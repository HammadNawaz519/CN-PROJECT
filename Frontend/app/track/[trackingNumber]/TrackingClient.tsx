import Link from "next/link";

export default function TrackingPage() {
  return (
    <main className="min-h-screen bg-[#E8E8E8] px-4 py-20 text-[#495464]">
      <section className="mx-auto max-w-xl border border-[#BBBFCA]/50 bg-[#F4F4F2] p-8 text-center shadow-xs">
        <h1 className="font-serif text-2xl font-medium">Order status</h1>
        <p className="mt-4 text-sm leading-6">
          Order status and updates are available from your account.
        </p>
        <Link
          href="/account"
          className="mt-6 inline-flex border border-[#495464] px-5 py-3 text-xs font-semibold uppercase tracking-widest hover:bg-[#495464] hover:text-[#F4F4F2]"
        >
          View my orders
        </Link>
      </section>
    </main>
  );
}
