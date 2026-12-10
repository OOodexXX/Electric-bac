import { SECTION_STATUS_LABELS, type SectionStatus } from "@/lib/navigation";

// شارة حالة القسم على الخلفيات الفاتحة/الداكنة العادية (بطاقات، صفحات). الشريط العلوي له ألوانه.
const STYLES: Record<SectionStatus, string> = {
  available: "bg-ok-soft text-ok",
  partial: "bg-warn-soft text-warn",
  planned: "border border-line bg-surface text-muted",
};

export function SectionStatusChip({ status, className = "" }: { status: SectionStatus; className?: string }) {
  return <span className={`chip shrink-0 ${STYLES[status]} ${className}`}>{SECTION_STATUS_LABELS[status]}</span>;
}
