// أيقونات خطية بسيطة (SVG داخلي، بلا مكتبة خارجية) بلون النص الحالي.
import type { SVGProps } from "react";

type IconProps = SVGProps<SVGSVGElement>;

function Base({ children, ...props }: IconProps) {
  return (
    <svg
      aria-hidden
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      {...props}
    >
      {children}
    </svg>
  );
}

export const icons = {
  dashboard: (p: IconProps) => (
    <Base {...p}>
      <rect x="3" y="3" width="7" height="9" rx="1.5" />
      <rect x="14" y="3" width="7" height="5" rx="1.5" />
      <rect x="14" y="12" width="7" height="9" rx="1.5" />
      <rect x="3" y="16" width="7" height="5" rx="1.5" />
    </Base>
  ),
  curriculum: (p: IconProps) => (
    <Base {...p}>
      <path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z" />
      <path d="M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5" />
      <path d="M9 8h7M9 12h5" />
    </Base>
  ),
  lab: (p: IconProps) => (
    <Base {...p}>
      <path d="M2 12h4l2-5 4 10 2-5h8" />
    </Base>
  ),
  exercises: (p: IconProps) => (
    <Base {...p}>
      <path d="M9 4h6M9 4a2 2 0 0 0-2 2H5v15h14V6h-2a2 2 0 0 0-2-2" />
      <path d="m9 13 2 2 4-4" />
    </Base>
  ),
  troubleshooting: (p: IconProps) => (
    <Base {...p}>
      <circle cx="11" cy="11" r="6.5" />
      <path d="m20.5 20.5-4.9-4.9M11 8v3.5M11 14h.01" />
    </Base>
  ),
  community: (p: IconProps) => (
    <Base {...p}>
      <path d="M21 15a2 2 0 0 1-2 2H8l-5 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
      <path d="M8 9h8M8 13h5" />
    </Base>
  ),
  assistant: (p: IconProps) => (
    <Base {...p}>
      <path d="M12 3l1.8 4.7L18.5 9.5l-4.7 1.8L12 16l-1.8-4.7L5.5 9.5l4.7-1.8z" />
      <path d="M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8z" />
    </Base>
  ),
  bac: (p: IconProps) => (
    <Base {...p}>
      <circle cx="12" cy="13" r="8" />
      <path d="M12 9v4l2.5 2.5M9 2h6" />
    </Base>
  ),
  bolt: (p: IconProps) => (
    <Base {...p}>
      <path d="M13 2 4 14h7l-1 8 9-12h-7z" />
    </Base>
  ),
  arrow: (p: IconProps) => (
    <Base {...p}>
      {/* سهم «إلى الأمام» في صفحة من اليمين إلى اليسار: يشير إلى اليسار. */}
      <path d="M19 12H5M11 6l-6 6 6 6" />
    </Base>
  ),
  arrowBack: (p: IconProps) => (
    <Base {...p}>
      <path d="M5 12h14M13 6l6 6-6 6" />
    </Base>
  ),
  circuit: (p: IconProps) => (
    <Base {...p}>
      <rect x="3" y="3" width="18" height="18" rx="2" />
      <path d="M7 12h3l1-2 2 4 1-2h3" />
    </Base>
  ),
};

export type IconName = keyof typeof icons;

export function Icon({ name, ...props }: { name: IconName } & IconProps) {
  const C = icons[name];
  return <C {...props} />;
}

// أيقونة كل قسم من أقسام القائمة الرئيسية (src/lib/navigation.ts).
const NAV_ICONS: Record<string, IconName> = {
  "/dashboard": "dashboard",
  "/curriculum": "curriculum",
  "/lab": "lab",
  "/exercises": "exercises",
  "/troubleshooting": "troubleshooting",
  "/community": "community",
  "/assistant": "assistant",
  "/bac": "bac",
};

export function navIcon(href: string): IconName {
  return NAV_ICONS[href] ?? "bolt";
}
