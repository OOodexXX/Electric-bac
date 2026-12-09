import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
      <p className="bg-gradient-to-l from-cyan-400 to-accent bg-clip-text font-mono text-7xl font-bold text-transparent" dir="ltr">
        404
      </p>
      <h1 className="mt-4 text-2xl font-bold text-heading">الصفحة غير موجودة</h1>
      <p className="mt-2 text-muted">ربما تغيّر الرابط أو حُذف المحتوى.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/" className="btn btn-primary">
          الصفحة الرئيسية
        </Link>
        <Link href="/curriculum" className="btn btn-secondary">
          المنهج
        </Link>
      </div>
    </section>
  );
}
