"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/ui";

/** Profile and yearbook are now one place, My page. The query (e.g. ?from=try) travels along. */
export default function Page() {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/dashboard/page${window.location.search}`);
  }, [router]);
  return <Skeleton />;
}
