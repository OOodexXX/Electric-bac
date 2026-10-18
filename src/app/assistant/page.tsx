import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/assistant").label };

export default function AssistantPage() {
  return <SectionPlaceholder href="/assistant" />;
}
