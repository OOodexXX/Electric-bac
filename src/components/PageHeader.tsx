import type { ReactNode } from "react";

// رأس موحّد لصفحات الأقسام: سطر صغير، عنوان، وصف، ومحتوى إضافي (تنبيهات، أزرار).
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: ReactNode;
  title: ReactNode;
  description?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <header className="mb-8">
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h1 className="mt-1 text-3xl font-bold leading-snug text-heading sm:text-4xl">{title}</h1>
      {description && <p className="mt-3 max-w-3xl text-lg leading-relaxed text-muted">{description}</p>}
      {children}
    </header>
  );
}
