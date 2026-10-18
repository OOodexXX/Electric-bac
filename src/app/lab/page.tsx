import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/lab").label };

export default function LabPage() {
  return <SectionPlaceholder href="/lab" />;
}
