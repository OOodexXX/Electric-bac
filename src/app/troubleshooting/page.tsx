import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/troubleshooting").label };

export default function TroubleshootingPage() {
  return <SectionPlaceholder href="/troubleshooting" />;
}
