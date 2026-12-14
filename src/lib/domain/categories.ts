import type { Category, Role, UrlKind } from "./types";

export interface CategoryRule {
  /** At least one URL must have one of these kinds. */
  requiredKinds: UrlKind[];
  roles: Role[];
  defaultRole: Role;
  defaultKind: UrlKind;
}

export const CATEGORY_RULES: Record<Category, CategoryRule> = {
  open_source_projects: {
    requiredKinds: ["repo"],
    roles: ["creator", "maintainer"],
    defaultRole: "creator",
    defaultKind: "repo",
  },
  open_source_collaborations: {
    requiredKinds: ["repo"],
    roles: ["contributor", "maintainer"],
    defaultRole: "contributor",
    defaultKind: "repo",
  },
  shared_apps: {
    requiredKinds: ["app"],
    roles: ["creator", "maintainer"],
    defaultRole: "creator",
    defaultKind: "app",
  },
  articles_resources: {
    requiredKinds: ["article", "recording", "slides"],
    roles: ["author"],
    defaultRole: "author",
    defaultKind: "article",
  },
  talks_workshops: {
    requiredKinds: ["event", "recording", "slides"],
    roles: ["speaker", "host"],
    defaultRole: "speaker",
    defaultKind: "event",
  },
  community_events: {
    requiredKinds: ["event", "recording"],
    roles: ["organizer", "host", "volunteer"],
    defaultRole: "organizer",
    defaultKind: "event",
  },
};

const CODE_HOSTS = ["github.com", "gitlab.com", "bitbucket.org", "codeberg.org"];

/** True when the URL points to a source-code host (used to keep private-code apps free of repo links). */
export function isCodeHostUrl(raw: string): boolean {
  try {
    const host = new URL(raw).hostname.replace(/^www\./, "");
    return CODE_HOSTS.includes(host);
  } catch {
    return false;
  }
}
