import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/curriculum").label };

export default function CurriculumPage() {
  return <SectionPlaceholder href="/curriculum" />;
}
