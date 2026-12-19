"use client";
import { useState } from "react";
import { CandidateReview } from "./CandidateReview";
import { SourcesStep } from "./SourcesStep";
import { useWorkspace } from "./WorkspaceContext";

/** The account's Import tab: search every place at once, then review the results on the same page. */
export function ImportPanel() {
  const { basePath } = useWorkspace();
  const [refreshKey, setRefreshKey] = useState(0);
  return (
    <div className="space-y-8">
      <SourcesStep reviewHref="#review" onImported={() => setRefreshKey((k) => k + 1)} />
      <CandidateReview refreshKey={refreshKey} nextHref={`${basePath}/yearbook`} />
    </div>
  );
}
