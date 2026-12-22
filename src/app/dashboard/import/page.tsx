"use client";
import { Suspense } from "react";
import { ImportFlow } from "@/components/workspace/ImportFlow";

export default function Page() {
  return (
    <Suspense>
      <ImportFlow />
    </Suspense>
  );
}
