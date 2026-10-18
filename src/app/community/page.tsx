import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/community").label };

export default function CommunityPage() {
  return <SectionPlaceholder href="/community" />;
}
