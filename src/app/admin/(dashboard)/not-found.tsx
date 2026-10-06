import Link from "next/link";

export default function AdminNotFound() {
  return (
    <div className="surface rounded-2xl p-10 text-center max-w-xl mx-auto mt-10">
      <h1 className="font-display text-2xl font-semibold mb-2">Not found</h1>
      <p className="text-black/60 mb-6">This record or page doesn&apos;t exist or has been removed.</p>
      <Link href="/admin" className="bg-brand text-white rounded-full px-5 py-2.5 font-medium hover:bg-brand-dark">
        Back to dashboard
      </Link>
    </div>
  );
}
