import Link from "next/link";

export default function NotFound() {
  return (
    <section className="mx-auto w-full max-w-3xl px-4 py-16 text-center">
      <p className="text-5xl font-bold text-electric">404</p>
      <h1 className="mt-4 text-2xl font-bold text-navy">الصفحة غير موجودة</h1>
      <p className="mt-2 text-muted">ربما تغيّر الرابط أو حُذف المحتوى.</p>
      <div className="mt-8 flex justify-center gap-3">
        <Link href="/" className="rounded-md bg-navy px-4 py-2 text-white hover:bg-navy-soft">
          الصفحة الرئيسية
        </Link>
        <Link
          href="/curriculum"
          className="rounded-md border border-line bg-white px-4 py-2 hover:border-electric"
        >
          المنهج
        </Link>
      </div>
    </section>
  );
}
