import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/bac").label };

export default function BacPage() {
  return <SectionPlaceholder href="/bac" />;
}
