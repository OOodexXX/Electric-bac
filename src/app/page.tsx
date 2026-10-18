import Link from "next/link";
import { NAV_ITEMS } from "@/lib/navigation";

const STEPS = [
  { title: "افهم", text: "شرح مبسط ثم علمي ثم رياضي لكل درس." },
  { title: "حاكِ", text: "غيّر قيم الدارة وشاهد أثر التغيير." },
  { title: "جرّب", text: "تجارب موجهة: توقّع، شغّل، ثم قارن." },
  { title: "حلّ", text: "تمارين بتصحيح مفصل وحلول خطوة بخطوة." },
  { title: "اختبر نفسك", text: "امتحانات بكالوريا تجريبية بتوقيت حقيقي." },
];

export default function HomePage() {
  return (
    <>
      <section className="bg-navy text-white">
        <div className="mx-auto max-w-7xl px-4 py-16 lg:py-24">
          <h1 className="max-w-3xl text-3xl font-bold leading-snug lg:text-5xl lg:leading-tight">
            الهندسة الكهربائية من رسوم ومعادلات مجردة إلى تجارب تفاعلية
          </h1>
          <p className="mt-5 max-w-2xl text-lg text-white/80">
            منصة لتلاميذ السنة الثالثة ثانوي، تقني رياضي — هندسة كهربائية، للتحضير
            لامتحان البكالوريا.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link
              href="/curriculum"
              className="rounded-md bg-electric px-5 py-3 font-semibold text-navy hover:bg-electric-soft"
            >
              ابدأ التعلم
            </Link>
            <Link
              href="/lab"
              className="rounded-md border border-white/40 px-5 py-3 font-semibold hover:bg-navy-soft"
            >
              ادخل المختبر
            </Link>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-12">
        <h2 className="text-2xl font-bold text-navy">طريقة التعلم</h2>
        <ol className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, i) => (
            <li key={step.title} className="rounded-lg border border-line bg-white p-5">
              <span className="text-sm font-semibold text-electric">{i + 1}</span>
              <h3 className="mt-1 text-lg font-bold">{step.title}</h3>
              <p className="mt-2 text-sm text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16">
        <h2 className="text-2xl font-bold text-navy">أقسام المنصة</h2>
        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {NAV_ITEMS.map((item) => (
            <li key={item.href}>
              <Link
                href={item.href}
                className="block h-full rounded-lg border border-line bg-white p-5 transition-colors hover:border-electric"
              >
                <h3 className="font-bold">{item.label}</h3>
                <p className="mt-2 text-sm text-muted">{item.description}</p>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </>
  );
}
