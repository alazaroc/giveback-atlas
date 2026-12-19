import { describe, expect, it } from "vitest";
import { toDashboardPath } from "@/lib/store/trialKeys";

describe("toDashboardPath", () => {
  it("sends both search and review steps to the account's Import page", () => {
    expect(toDashboardPath("/try")).toBe("/dashboard/import");
    expect(toDashboardPath("/try/review")).toBe("/dashboard/import");
  });

  it("keeps the same page when the account has it", () => {
    expect(toDashboardPath("/try/yearbook")).toBe("/dashboard/yearbook");
    expect(toDashboardPath("/elsewhere")).toBe("/dashboard");
  });
});
