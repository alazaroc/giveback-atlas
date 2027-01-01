import { socialLinksOf } from "@/lib/domain/socialLinks";
import type { Category, Contribution, Profile } from "@/lib/domain/types";

/** schema.org description of a public profile: one Person and the list of what they shared. No counts or scores. */
type JsonLd = Record<string, unknown>;

const TYPE_BY_CATEGORY: Record<Category, string> = {
  open_source_projects: "SoftwareSourceCode",
  open_source_collaborations: "CreativeWork",
  shared_apps: "SoftwareApplication",
  articles_resources: "Article",
  talks_workshops: "Event",
  community_events: "Event",
};

/** How the profile owner relates to each kind of item, in schema.org terms. */
function ownerRelation(category: Category, role: Contribution["role"], personId: string): JsonLd {
  const person = { "@id": personId };
  if (category === "talks_workshops") return { performer: person };
  if (category === "community_events") return role === "organizer" ? { organizer: person } : { contributor: person };
  if (category === "open_source_collaborations") return { contributor: person };
  return { author: person };
}

function absolute(url: string, origin: string): string | null {
  if (url.startsWith("/")) return `${origin}${url}`;
  return /^https?:\/\//i.test(url) ? url : null;
}

function itemOf(c: Contribution, origin: string, personId: string): JsonLd | null {
  const urls = c.urls.map((u) => ({ ...u, url: absolute(u.url, origin) })).filter((u): u is typeof u & { url: string } => u.url !== null);
  const main = urls.find((u) => u.isCanonical) ?? urls[0];
  if (!main) return null;
  const type = TYPE_BY_CATEGORY[c.category];
  const others = urls.filter((u) => u !== main).map((u) => u.url);
  return {
    "@type": type,
    name: c.title,
    ...(c.description ? { description: c.description } : {}),
    url: main.url,
    ...(others.length > 0 ? { sameAs: others } : {}),
    ...(c.firstPublishedAt ? { [type === "Event" ? "startDate" : "datePublished"]: c.firstPublishedAt } : {}),
    ...(type === "SoftwareSourceCode" && c.urls.find((u) => u.kind === "repo")
      ? { codeRepository: c.urls.find((u) => u.kind === "repo")!.url }
      : {}),
    ...ownerRelation(c.category, c.role, personId),
  };
}

export function profileJsonLd(profile: Profile, contributions: Contribution[], origin: string, avatarUrl: string | null): JsonLd {
  const pageUrl = `${origin}/u/${profile.slug}`;
  const personId = `${pageUrl}#person`;
  const items = contributions.map((c) => itemOf(c, origin, personId)).filter((item): item is JsonLd => item !== null);
  return {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "ProfilePage",
        "@id": pageUrl,
        url: pageUrl,
        name: `${profile.displayName}'s Giveback Profile`,
        mainEntity: { "@id": personId },
      },
      {
        "@type": "Person",
        "@id": personId,
        name: profile.displayName,
        url: pageUrl,
        ...(profile.bio ? { description: profile.bio } : {}),
        ...(avatarUrl ? { image: `${origin}${avatarUrl}` } : {}),
        ...(socialLinksOf(profile).length ? { sameAs: socialLinksOf(profile).map((l) => l.url) } : {}),
      },
      {
        "@type": "ItemList",
        name: `What ${profile.displayName} shared with the community`,
        itemListElement: items.map((item, index) => ({ "@type": "ListItem", position: index + 1, item })),
      },
    ],
  };
}

/** JSON for an inline <script>: `<` and line separators are escaped so no value can close the tag. */
export function serializeJsonLd(data: JsonLd): string {
  return JSON.stringify(data)
    .replace(/</g, "\\u003c")
    .replace(/\u2028/g, "\\u2028")
    .replace(/\u2029/g, "\\u2029");
}
