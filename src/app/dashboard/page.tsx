"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
import { Skeleton } from "@/components/ui";

/** The workspace opens on Contributions, not on the profile form. The query (e.g. ?from=try) travels along. */
export default function Page() {
  const router = useRouter();
  useEffect(() => {
    router.replace(`/dashboard/contributions${window.location.search}`);
  }, [router]);
  return <Skeleton />;
}
