import type { Metadata } from "next";
import { SectionPlaceholder } from "@/components/SectionPlaceholder";
import { getNavItem } from "@/lib/navigation";

export const metadata: Metadata = { title: getNavItem("/exercises").label };

export default function ExercisesPage() {
  return <SectionPlaceholder href="/exercises" />;
}
