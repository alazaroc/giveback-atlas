import { describe, expect, it } from "vitest";
import { DEMO_CONTRIBUTIONS, DEMO_PROFILE } from "@/content/demo";
import type { Contribution } from "@/lib/domain/types";
import { profileJsonLd, serializeJsonLd } from "@/lib/seo/profileJsonLd";

const ORIGIN = "https://giveback-atlas.amplify.app";
type Node = Record<string, unknown> & { "@type": string };

function graphOf(contributions: Contribution[], profile = DEMO_PROFILE) {
  const data = profileJsonLd(profile, contributions, ORIGIN, null);
  return { data, nodes: data["@graph"] as Node[] };
}

function items(nodes: Node[]) {
  const list = nodes.find((n) => n["@type"] === "ItemList")!;
  return (list.itemListElement as { position: number; item: Node }[]).map((e) => e.item);
}

describe("profileJsonLd", () => {
  it("describes the page, the person and the list of what they shared", () => {
    const { nodes } = graphOf(DEMO_CONTRIBUTIONS);
    expect(nodes.map((n) => n["@type"])).toEqual(["ProfilePage", "Person", "ItemList"]);
    expect(nodes[0].mainEntity).toEqual({ "@id": nodes[1]["@id"] });
  });

  it("lists every contribution with a link, in order, each tied to the person", () => {
    const { nodes } = graphOf(DEMO_CONTRIBUTIONS);
    const listed = items(nodes);
    expect(listed).toHaveLength(DEMO_CONTRIBUTIONS.length);
    for (const item of listed) {
      expect(String(item.url)).toMatch(/^https?:\/\//);
      expect(JSON.stringify(item)).toContain("#person");
    }
  });

  it("uses the schema.org type that fits each category", () => {
    const base = DEMO_CONTRIBUTIONS[0];
    const types = (["open_source_projects", "shared_apps", "articles_resources", "talks_workshops"] as const).map(
      (category) => items(graphOf([{ ...base, category }]).nodes)[0]["@type"],
    );
    expect(types).toEqual(["SoftwareSourceCode", "SoftwareApplication", "Article", "Event"]);
  });

  it("gives talks a performer and organized events an organizer", () => {
    const base = DEMO_CONTRIBUTIONS[0];
    const talk = items(graphOf([{ ...base, category: "talks_workshops", role: "speaker" }]).nodes)[0];
    const event = items(graphOf([{ ...base, category: "community_events", role: "organizer" }]).nodes)[0];
    expect(talk.performer).toBeDefined();
    expect(event.organizer).toBeDefined();
  });

  it("skips contributions without a usable link instead of inventing one", () => {
    const base = DEMO_CONTRIBUTIONS[0];
    const { nodes } = graphOf([{ ...base, urls: [{ url: "javascript:alert(1)", kind: "other", isCanonical: true }] }, base]);
    expect(items(nodes)).toHaveLength(1);
  });

  it("carries no counts, scores or rankings", () => {
    const text = JSON.stringify(graphOf(DEMO_CONTRIBUTIONS).data);
    expect(text).not.toMatch(/numberOfItems|aggregateRating|interactionStatistic|ratingValue/);
  });
});

describe("serializeJsonLd", () => {
  it("cannot be used to close the script tag", () => {
    const out = serializeJsonLd({ name: "</script><script>alert(1)</script>" });
    expect(out).not.toContain("</script>");
    expect(JSON.parse(out).name).toBe("</script><script>alert(1)</script>");
  });
});
