import { randomBytes } from "node:crypto";
import { expect, test, type Page } from "@playwright/test";

const IMPORT_FIXTURE = {
  items: [
    {
      externalId: "github:repo:noa/queue-kit",
      canonicalKey: "github:repo:noa/queue-kit",
      sourcePlatform: "github",
      category: "open_source_projects",
      role: "creator",
      title: "queue kit",
      description: "Retry helpers",
      urls: [{ url: "https://github.com/noa/queue-kit", kind: "repo", isCanonical: true }],
      firstPublishedAt: "2026-02-11",
      lastUpdatedAt: null,
      verified: false,
    },
    {
      externalId: "rss:x",
      canonicalKey: "url:blog.example.com/renewed-cert",
      sourcePlatform: "rss",
      category: "articles_resources",
      role: "author",
      title: "How I renewed my certification",
      description: "",
      urls: [{ url: "https://blog.example.com/renewed-cert", kind: "article", isCanonical: true }],
      firstPublishedAt: "2026-03-01",
      lastUpdatedAt: null,
      verified: false,
    },
  ],
  partial: false,
  notes: [],
};

const tab = (page: Page, name: string) =>
  page.getByRole("navigation", { name: "Workspace" }).getByRole("link", { name, exact: true }).click();

async function addTalk(page: Page, title: string) {
  await page.getByRole("button", { name: "+ Add a contribution" }).click();
  await page.getByRole("radio", { name: "Talks & workshops" }).check();
  await page.getByLabel("Title").fill(title);
  await page.getByLabel("Short description").fill("Delivered at a local meetup.");
  await page.getByLabel("First published", { exact: true }).fill(`${new Date().getFullYear()}-03-14`);
  await page.getByLabel("Link 1", { exact: true }).fill("https://meetup.example.com/talk");
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
}

const steps = (page: Page, name: string) =>
  page
    .getByRole("navigation", { name: "Steps" })
    .getByRole("link", { name: new RegExp(name) })
    .click();

/** Step 1 with a GitHub username and a blog at once: one button searches both. */
async function searchPlaces(page: Page) {
  await page.getByLabel("GitHub username").fill("noa");
  await page.getByLabel("Blog or profile address 1").fill("blog.example.com");
  await page.getByRole("button", { name: "Find my contributions" }).click();
  await expect(page.getByText("What we found")).toBeVisible();
}

test("sandbox: four steps without an account @mobile", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/import", async (route) => {
    calls.push(JSON.parse(route.request().postData() ?? "{}").type);
    await route.fulfill({ json: IMPORT_FIXTURE });
  });
  await page.goto("/try");
  await expect(page.getByText("You're trying Giveback Atlas without an account")).toBeVisible();
  await expect(page.getByRole("navigation", { name: "Workspace" })).toHaveCount(0);

  await page.getByRole("radio", { name: "Everything" }).check({ force: true });
  await expect(page.getByText(/Going further back can bring hundreds/)).toBeVisible();
  await page.getByRole("radio", { name: /This year|Since/ }).check({ force: true });

  await searchPlaces(page);
  expect(calls.sort()).toEqual(["github", "rss"]);
  await page.getByRole("link", { name: /Review 2 contributions/ }).click();
  await expect(page).toHaveURL(/\/try\/review$/);

  await expect(page.getByText(/looks certification-related/)).toBeVisible();
  await expect(page.getByText("from blog.example.com")).toBeVisible();
  await page.getByRole("button", { name: "Accept", exact: true }).first().click();
  await expect(page.getByText("Added to your catalog.")).toBeVisible();
  await page.getByRole("button", { name: "Not a contribution" }).click();
  await expect(page.getByText("All reviewed")).toBeVisible();
  await addTalk(page, "Talk: what I learned shipping small tools");

  await steps(page, "Your 20");
  // Highlights and story are optional: the preview already shows the year's latest contributions.
  await page.getByRole("button", { name: "Preview the yearbook page" }).click();
  await expect(page.getByRole("heading", { name: /Talk: what I learned/ })).toBeVisible();
  await page.getByLabel("Your name on the image").fill("Noa");
  await page.getByRole("button", { name: "Use this name" }).click();
  await expect(page.getByLabel("Your name on the image")).toHaveCount(0);
  await page.getByRole("checkbox", { name: /Talk: what I learned/ }).check();
  await page.getByRole("radio", { name: "Favorite" }).check();
  await page.getByLabel("Headline").fill("Small tools, shared");
  await page.getByRole("button", { name: "Create image" }).click();
  await expect(page.getByRole("img", { name: /yearbook image/ })).toBeVisible();
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem("giveback-sandbox-v1") ?? "{}").contributions.length)).toBe(2);

  // Going back to step 1 keeps what was typed.
  await steps(page, "Your places");
  await expect(page.getByLabel("GitHub username")).toHaveValue("noa");
  await expect(page.getByLabel("Blog or profile address 1")).toHaveValue("blog.example.com");
});

test("step 1 refuses a platform home page before searching @mobile", async ({ page }) => {
  let called = false;
  await page.route("**/api/import", (route) => {
    called = true;
    return route.fulfill({ json: IMPORT_FIXTURE });
  });
  await page.goto("/try");
  await page.getByLabel("Blog or profile address 1").fill("dev.to");
  await page.getByRole("button", { name: "Find my contributions" }).click();
  await expect(page.getByText(/Paste your own profile/)).toBeVisible();
  expect(called).toBe(false);
});

test("review: decide later keeps a candidate, and a skipped one can come back @mobile", async ({ page }) => {
  await page.route("**/api/import", (route) => route.fulfill({ json: IMPORT_FIXTURE }));
  await page.goto("/try");
  await page.getByLabel("GitHub username").fill("noa");
  await page.getByRole("button", { name: "Find my contributions" }).click();
  await page.getByRole("link", { name: /Review 2 contributions/ }).click();

  await page.getByRole("button", { name: "Decide later" }).first().click();
  await page.getByRole("button", { name: "Not a contribution" }).first().click();
  await expect(page.getByText("Nothing to review yet")).toBeVisible();

  await page.getByRole("button", { name: /1 to decide later/ }).click();
  await page.getByRole("button", { name: "Review now" }).click();
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toBeVisible();

  await page.getByRole("button", { name: /1 skipped/ }).click();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(page.getByRole("button", { name: "Accept", exact: true })).toHaveCount(2);
});

test("header links reach Example, Discover and Try it on a phone @mobile", async ({ page }) => {
  await page.goto("/");
  const nav = page.locator("nav[aria-label^='Main']:visible");
  for (const [name, url] of [
    ["Discover", /\/discover/],
    ["Try it", /\/try/],
    ["Example", /\/u\/demo/],
  ] as const) {
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(url);
  }
});

test("the old start page leads to step 1", async ({ page }) => {
  await page.goto("/create");
  await expect(page).toHaveURL(/\/try$/);
  await expect(page.getByRole("heading", { name: "Where do you share your work?" })).toBeVisible();
});

test("trial to account: value first, sign up, everything saved, continue where you left off", async ({ page }) => {
  const email = `e2e-trial-${Date.now()}@example.com`;
  const slug = `e2e-t-${Date.now().toString(36)}`;
  await page.route("**/api/import", (route) => route.fulfill({ json: IMPORT_FIXTURE }));

  await page.goto("/try");
  await page.getByLabel("GitHub username").fill("noa");
  await page.getByRole("button", { name: "Find my contributions" }).click();
  await page.getByRole("link", { name: /Review 2 contributions/ }).click();
  await page.getByRole("button", { name: "Accept", exact: true }).first().click();
  await expect(page.getByText("Added to your catalog.")).toBeVisible();

  // Value shown: the contextual invitation replaces the quiet note.
  await steps(page, "Your 20");
  await expect(page).toHaveURL(/\/try\/yearbook$/);
  await expect(page.getByText("Your Giveback Profile is taking shape.")).toBeVisible();
  await page.getByRole("link", { name: "Create my free account" }).click();
  await expect(page).toHaveURL(/\/sign-up\?from=try/);

  await page.getByLabel("Name").fill("Trial Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(randomBytes(12).toString("base64"));
  await page.getByRole("button", { name: "Create account" }).click();
  await expect(page).toHaveURL(/\/dashboard\?from=try/);

  await page.getByLabel("Your name").fill("Trial Person");
  await page.getByLabel("Profile address").fill(slug);
  await page.getByRole("button", { name: "Create and publish my profile" }).click();

  await expect(page.getByText(/Your trial is saved: 1 contributions/)).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("giveback-sandbox-v1"))).toBeNull();
  await page.getByRole("link", { name: "Continue where you left off" }).click();
  await expect(page).toHaveURL(/\/dashboard\/yearbook$/);

  await tab(page, "Contributions");
  await expect(page).toHaveURL(/\/dashboard\/contributions$/);
  await expect(page.getByText("queue kit", { exact: true })).toBeVisible();

  await tab(page, "Profile & privacy");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/\/\?deleted=1/);
});

test("account: sign up, publish, unpublish and delete", async ({ page, browser }) => {
  test.setTimeout(180_000); // many pages, each compiled on first visit by the dev server
  const email = `e2e-${Date.now()}@example.com`;
  const slug = `e2e-${Date.now().toString(36)}`;
  const password = randomBytes(12).toString("base64");
  const talk = `A public talk about retries ${slug}`;

  await page.goto("/sign-up");
  await page.getByLabel("Name").fill("E2E Person");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Create account" }).click();

  await page.getByLabel("Your name").fill("E2E Person");
  await page.getByLabel("Profile address").fill(slug);
  await page.getByRole("button", { name: "Create my profile" }).click();
  await expect(page.getByText("Your profile is private").first()).toBeVisible();

  await tab(page, "Contributions");
  await addTalk(page, talk);

  const anonymous = await browser.newContext();
  const visitor = await anonymous.newPage();
  expect((await visitor.goto(`/u/${slug}`))?.status()).toBe(404);

  await tab(page, "Profile & privacy");
  await expect(page.getByRole("button", { name: "Publish my profile" })).toBeDisabled();
  // Discover and search engines are offered only once you choose to publish, pre-selected; here we opt out.
  await expect(page.getByLabel("Also list me in Discover")).toHaveCount(0);
  await page.getByLabel(/I want to publish this information/).check();
  await expect(page.getByLabel("Also list me in Discover")).toBeChecked();
  await page.getByLabel("Also list me in Discover").uncheck();
  await page.getByLabel("Also allow search engines").uncheck();
  await page.getByRole("button", { name: "Publish my profile" }).click();
  await expect(page.getByText("Published. Share your profile link!")).toBeVisible();

  expect((await visitor.goto(`/u/${slug}`))?.status()).toBe(200);
  await expect(visitor.getByText(talk)).toBeVisible();
  await expect(visitor.getByRole("button", { name: "Copy link" })).toBeVisible();
  await expect(visitor.getByRole("link", { name: "Share on LinkedIn" })).toHaveAttribute("href", /linkedin\.com\/sharing/);

  // Publishing doesn't list the profile in Discover; that's a separate opt-in.
  await visitor.goto(`/discover?q=${slug}`);
  await expect(visitor.getByText(talk)).toHaveCount(0);
  await page.getByLabel("Show me in Discover").check();
  await expect(page.getByText("You're in Discover.")).toBeVisible();
  await visitor.goto(`/discover?q=${slug}`);
  await expect(visitor.getByText(talk)).toBeVisible();
  await expect(visitor.getByRole("link", { name: /Shared by E2E Person/ })).toBeVisible();

  await page.getByRole("button", { name: "Unpublish my profile" }).click();
  await expect(page.getByText(/Unpublished/)).toBeVisible();
  expect((await visitor.goto(`/u/${slug}`))?.status()).toBe(404);
  await anonymous.close();

  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete everything" }).click();
  await expect(page).toHaveURL(/\/\?deleted=1/);

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
});
