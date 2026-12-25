import AxeBuilder from "@axe-core/playwright";
import { expect, test } from "@playwright/test";

const BANNED = /\b(leaderboard|ranking|rank #|percentile|streak|impact score|followers)\b/i;

test.describe("home @mobile", () => {
  test("shows every section of the editorial brief in order", async ({ page }) => {
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("What did you give back this year?");
    const headings = await page.getByRole("heading", { level: 2 }).allTextContents();
    const expected = [
      "More than a year in review",
      "What counts as giving back?",
      "This isn't a leaderboard.",
      "Share more than a number.",
      "How it works",
      "The community has given us so much. What can we give back?",
    ];
    const positions = expected.map((h) => headings.findIndex((x) => x.includes(h)));
    expect(positions.every((p) => p >= 0)).toBe(true);
    expect([...positions].sort((a, b) => a - b)).toEqual(positions);
    await expect(page.getByText("Demo data").first()).toBeVisible();
  });

  test("CTAs lead to onboarding and the example", async ({ page }) => {
    await page.goto("/");
    const actions = page.locator("section").first().getByRole("list").first().getByRole("link");
    // Discover is the main action, then the finished example, then building your own.
    await expect(actions).toHaveCount(3);
    await expect(actions.nth(0)).toHaveAttribute("href", "/discover");
    await expect(actions.nth(1)).toHaveAttribute("href", "/u/demo");
    await expect(actions.nth(2)).toHaveAttribute("href", "/try");
  });

  test("uses no scoring language outside the exclusions statement", async ({ page }) => {
    await page.goto("/");
    const text = await page.locator("main").evaluate((main) => {
      const clone = main.cloneNode(true) as HTMLElement;
      clone.querySelector('[aria-labelledby="exclusions"]')?.remove();
      return clone.innerText;
    });
    expect(text).not.toMatch(BANNED);
  });

  test("renders without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await page.goto("/u/demo?category=talks_workshops");
    await expect(page.getByText("Talk: Retries, timeouts and the bugs between them")).toBeVisible();
    await context.close();
  });

  for (const width of [360, 768, 1280]) {
    test(`has no accessibility violations at ${width}px`, async ({ page }) => {
      await page.setViewportSize({ width, height: 900 });
      for (const path of ["/", "/u/demo", "/u/demo/2026", "/try", "/privacy", "/discover"]) {
        await page.goto(path);
        const results = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21aa"]).analyze();
        expect(results.violations.map((v) => `${path}: ${v.id} (${v.nodes.length})`)).toEqual([]);
        const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
        expect(overflow, `${path} scrolls sideways`).toBeLessThanOrEqual(1);
      }
    });
  }
});

test.describe("demo profile and yearbook", () => {
  test("filters live in the URL and every item has visible source links", async ({ page }) => {
    await page.goto("/u/demo");
    await expect(page.getByText("This is a fictional profile")).toBeVisible();
    const cards = page.locator("article");
    expect(await cards.count()).toBeGreaterThan(10);
    for (const card of await cards.all()) expect(await card.getByRole("link").count()).toBeGreaterThan(0);

    await page.getByLabel("Year", { exact: true }).selectOption("2025");
    await page.getByRole("button", { name: "Filter" }).click();
    await expect(page).toHaveURL(/year=2025/);
    await expect(page.getByText("Clearer error messages in a schema validator")).toHaveCount(0);
    await expect(page.getByText("Spanish translation of a CLI's getting-started guide")).toBeVisible();
  });

  test("an item anchor and its demo link work", async ({ page }) => {
    await page.goto("/u/demo#c-queue-kit");
    await expect(page.locator("#c-queue-kit")).toBeVisible();
    await page.locator("#c-queue-kit").getByRole("link").first().click();
    await expect(page.getByRole("heading", { level: 1 })).toContainText("queue-kit");
  });

  test("yearbook page shows favorite and offers three image downloads", async ({ page, request }) => {
    await page.goto("/u/demo/2026");
    await expect(page.getByRole("heading", { name: "My favorite" })).toBeVisible();
    for (const format of ["landscape", "square", "portrait"]) {
      const response = await request.get(`/u/demo/2026/image/${format}`);
      expect(response.status()).toBe(200);
      expect(response.headers()["content-type"]).toBe("image/png");
    }
    const meta = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(meta).toContain("/u/demo/2026/image/landscape");
  });

  test("unknown profiles and yearbooks return 404", async ({ request }) => {
    expect((await request.get("/u/nobody-here")).status()).toBe(404);
    expect((await request.get("/u/demo/2019")).status()).toBe(404);
    expect((await request.get("/u/demo/2026/image/huge")).status()).toBe(404);
  });

  test("discover shows the world map", async ({ page }) => {
    await page.goto("/discover");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("People who give back, around the world");
    expect(await page.locator("svg path").count()).toBeGreaterThan(150);
  });

  test("the profile timeline links each dot to its contribution", async ({ page }) => {
    await page.goto("/u/demo");
    const dot = page.getByRole("figure", { name: "Timeline of contributions by month" }).getByRole("link").first();
    await expect(dot).toHaveAttribute("href", /#c-/);
  });

  test("security headers are set", async ({ request }) => {
    const headers = (await request.get("/")).headers();
    expect(headers["content-security-policy"]).toContain("frame-ancestors 'none'");
    expect(headers["x-content-type-options"]).toBe("nosniff");
    expect(headers["referrer-policy"]).toBe("strict-origin-when-cross-origin");
    expect(headers["x-powered-by"]).toBeUndefined();
  });
});
