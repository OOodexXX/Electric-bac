import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/dashboard").label };

export default function DashboardPage() {
  return <SectionPlaceholder href="/dashboard" />;
}
