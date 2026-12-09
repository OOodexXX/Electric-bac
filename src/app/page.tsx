import Link from "next/link";
import { Icon, navIcon } from "@/components/icons";
import { NAV_ITEMS } from "@/lib/navigation";

const STEPS = [
  { title: "افهم", text: "شرح مبسط ثم علمي ثم رياضي لكل درس." },
  { title: "حاكِ", text: "غيّر قيم الدارة وشاهد أثر التغيير." },
  { title: "جرّب", text: "تجارب موجهة: توقّع، شغّل، ثم قارن." },
  { title: "حلّ", text: "تمارين بتصحيح مفصل وحلول خطوة بخطوة." },
  { title: "اختبر نفسك", text: "امتحانات بكالوريا تجريبية بتوقيت حقيقي." },
];

// الأقسام المتاحة الآن (المرحلتان 1 و 2) تظهر أولًا، والباقي بشارة «قريبًا».
const BUILT_PHASES = 2;

export default function HomePage() {
  return (
    <>
      <section className="circuit-grid relative overflow-hidden bg-navy text-white">
        <div className="mx-auto grid max-w-7xl items-center gap-10 px-4 py-16 lg:grid-cols-[1.25fr_1fr] lg:py-24">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-cyan-300/30 bg-cyan-300/10 px-3 py-1 text-sm text-cyan-200">
              <span aria-hidden className="h-1.5 w-1.5 rounded-full bg-cyan-300" />
              3 ثانوي · تقني رياضي — هندسة كهربائية
            </p>
            <h1 className="mt-5 max-w-3xl text-3xl font-bold leading-snug lg:text-5xl lg:leading-tight">
              الهندسة الكهربائية من رسوم ومعادلات مجردة إلى{" "}
              <span className="bg-gradient-to-l from-cyan-300 to-sky-400 bg-clip-text text-transparent">تجارب تفاعلية</span>
            </h1>
            <p className="mt-5 max-w-2xl text-lg leading-relaxed text-white/75">
              منصة لتلاميذ السنة الثالثة ثانوي، تقني رياضي — هندسة كهربائية، للتحضير لامتحان البكالوريا.
            </p>
            <div className="mt-8 flex flex-wrap gap-3">
              <Link
                href="/curriculum"
                className="btn bg-cyan-400 text-navy shadow-[0_0_24px_-6px_rgb(34_211_238/0.8)] hover:bg-cyan-300"
              >
                ابدأ التعلم
                <Icon name="arrow" className="h-4 w-4" />
              </Link>
              <Link href="/lab" className="btn border border-white/25 text-white hover:bg-white/10">
                <Icon name="lab" className="h-4 w-4" />
                ادخل المختبر
              </Link>
            </div>
          </div>

          <HeroCircuit />
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14">
        <p className="eyebrow">خمس خطوات لكل درس</p>
        <h2 className="mt-1 text-2xl font-bold text-heading sm:text-3xl">طريقة التعلم</h2>
        <ol className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
          {STEPS.map((step, i) => (
            <li key={step.title} className="card relative p-5">
              <span className="grid h-9 w-9 place-items-center rounded-full bg-electric-soft text-sm font-bold text-heading">
                {i + 1}
              </span>
              <h3 className="mt-3 text-lg font-bold text-heading">{step.title}</h3>
              <p className="mt-1.5 text-sm leading-relaxed text-muted">{step.text}</p>
            </li>
          ))}
        </ol>
      </section>

      <section className="mx-auto max-w-7xl px-4 pb-16">
        <p className="eyebrow">كل ما تحتاجه في مكان واحد</p>
        <h2 className="mt-1 text-2xl font-bold text-heading sm:text-3xl">أقسام المنصة</h2>
        <ul className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {NAV_ITEMS.map((item) => {
            const soon = item.phase > BUILT_PHASES;
            return (
              <li key={item.href}>
                <Link href={item.href} className="card-link group flex h-full flex-col p-5">
                  <span className="flex items-start justify-between gap-2">
                    <span
                      className={`grid h-11 w-11 place-items-center rounded-xl ${
                        soon ? "bg-surface text-muted" : "bg-electric-soft text-electric"
                      }`}
                    >
                      <Icon name={navIcon(item.href)} className="h-6 w-6" />
                    </span>
                    {soon && <span className="chip bg-surface text-muted">قريبًا</span>}
                  </span>
                  <h3 className="mt-4 font-bold text-heading">{item.label}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-muted">{item.description}</p>
                </Link>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}

// رسم زخرفي: دارة RC بسيطة ومنحنى شحن المكثف. لا يحمل معلومة، فهو مخفي عن قارئ الشاشة.
function HeroCircuit() {
  return (
    <div aria-hidden className="relative hidden lg:block">
      <div className="absolute -inset-6 rounded-[2rem] bg-cyan-400/10 blur-2xl" />
      <div className="relative rounded-2xl border border-white/10 bg-navy-deep/70 p-6 shadow-2xl backdrop-blur">
        <div className="mb-4 flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-rose-400/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-amber-300/80" />
          <span className="h-2.5 w-2.5 rounded-full bg-emerald-400/80" />
        </div>
        <svg viewBox="0 0 320 200" className="w-full" fill="none" strokeLinecap="round" strokeLinejoin="round">
          {/* المحاور */}
          <path d="M30 170H300M30 170V20" stroke="rgb(255 255 255 / 0.25)" strokeWidth="1.5" />
          {[60, 100, 140].map((y) => (
            <path key={y} d={`M30 ${y}H300`} stroke="rgb(255 255 255 / 0.07)" strokeWidth="1" />
          ))}
          {/* منحنى الشحن u = E(1 - e^-t/τ) */}
          <path
            d="M30 170 C 70 80, 110 50, 170 42 S 260 36, 300 35"
            stroke="url(#g)"
            strokeWidth="3"
          />
          <path d="M30 35H300" stroke="rgb(34 211 238 / 0.35)" strokeWidth="1" strokeDasharray="4 5" />
          <text x="270" y="28" fill="rgb(165 243 252)" fontSize="11" fontFamily="ui-monospace, monospace">
            E
          </text>
          <text x="282" y="186" fill="rgb(255 255 255 / 0.5)" fontSize="11" fontFamily="ui-monospace, monospace">
            t
          </text>
          <defs>
            <linearGradient id="g" x1="0" x2="1">
              <stop offset="0" stopColor="#22d3ee" />
              <stop offset="1" stopColor="#38bdf8" />
            </linearGradient>
          </defs>
        </svg>
        <div className="mt-4 grid grid-cols-3 gap-3 text-center font-mono text-xs" dir="ltr">
          <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-2">
            <div className="text-white/50">R</div>
            <div className="mt-0.5 text-cyan-200">10 kΩ</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-2">
            <div className="text-white/50">C</div>
            <div className="mt-0.5 text-cyan-200">100 µF</div>
          </div>
          <div className="rounded-lg border border-white/10 bg-white/5 px-2 py-2">
            <div className="text-white/50">τ = RC</div>
            <div className="mt-0.5 text-amber-200">1 s</div>
          </div>
        </div>
      </div>
    </div>
  );
}
