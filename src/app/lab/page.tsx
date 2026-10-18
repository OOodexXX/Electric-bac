import type { Metadata } from "next";
import { CircuitEditor } from "@/components/lab/CircuitEditor";

export const metadata: Metadata = { title: "المختبر" };

export default function LabPage() {
  return (
    <>
      <h1 className="sr-only">مختبر الدارات</h1>
      <CircuitEditor />
    </>
  );
}
