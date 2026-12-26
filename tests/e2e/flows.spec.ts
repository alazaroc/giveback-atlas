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

const COUNTRY = "ES";

/** Deleting an account asks for a confirmation dialog, then lands on the home with a visible message. */
async function deleteAccount(page: Page) {
  await page.goto("/dashboard/settings");
  await page.getByLabel("Type DELETE to confirm").fill("DELETE");
  await page.getByRole("button", { name: "Delete everything" }).click();
  const dialog = page.getByRole("dialog", { name: "Delete your account?" });
  await expect(dialog.getByText("This can't be undone", { exact: false })).toBeVisible();
  await dialog.getByRole("button", { name: "Yes, delete everything" }).click();
  await expect(page).toHaveURL(/\/\?deleted=1/);
  await expect(page.getByText("Your account and all its data were deleted.")).toBeVisible();
}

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

/** Step 1 with a GitHub username and a blog at once: one button searches both. */
async function searchPlaces(page: Page) {
  await page.getByLabel("GitHub username").fill("noa");
  await page.getByLabel("Blog or profile address 1").fill("blog.example.com");
  await page.getByRole("button", { name: "Find my contributions" }).click();
  await expect(page.getByText("What we found")).toBeVisible();
}

const step = (page: Page, n: number, name: string) => expect(page.getByText(`Step ${n} of 5 · ${name}`)).toBeVisible();

test("trial window: find, review one by one, preview, then the account @mobile", async ({ page }) => {
  const calls: string[] = [];
  await page.route("**/api/import", async (route) => {
    calls.push(JSON.parse(route.request().postData() ?? "{}").type);
    await route.fulfill({ json: IMPORT_FIXTURE });
  });
  await page.goto("/try");
  await step(page, 1, "Find");
  // One window, forced steps: no tabs, no big banner, no way to jump ahead.
  await expect(page.getByRole("navigation", { name: "Workspace" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Create my free account" })).toHaveCount(0);

  await page.getByRole("radio", { name: "Everything" }).check({ force: true });
  await expect(page.getByText(/Going further back can bring hundreds/)).toBeVisible();
  await page.getByRole("radio", { name: /This year|Since/ }).check({ force: true });

  await searchPlaces(page);
  expect(calls.sort()).toEqual(["github", "rss"]);
  await page.getByRole("button", { name: /Review 2 contributions/ }).click();

  await step(page, 2, "Review");
  await expect(page.getByText("1 of 2", { exact: true })).toBeVisible();
  await expect(page.getByText("not verified")).toHaveCount(0);
  await page.getByRole("button", { name: "Add to my catalog" }).click();
  await expect(page.getByText("2 of 2", { exact: true })).toBeVisible();
  await expect(page.getByText(/looks certification-related/)).toBeVisible();
  await expect(page.getByText("from blog.example.com")).toBeVisible();
  await page.getByRole("button", { name: "Not a contribution" }).click();
  await expect(page.getByText("All reviewed")).toBeVisible();
  await page.getByRole("button", { name: "Continue" }).click();

  await step(page, 3, "Preview");
  await page.getByLabel("Your name").fill("Noa");
  // Numbers are plain checkboxes, not hidden in a drop-down.
  await page.getByRole("checkbox", { name: /Show “1 open-source projects”/ }).check();
  await expect(page.getByLabel("Numbers you chose to show")).toContainText("1 open-source projects");
  expect(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)).toBe(true);
  await page.getByRole("button", { name: /save it with a free account/ }).click();

  await step(page, 4, "Account");
  await expect(page.getByRole("heading", { name: "Create your free account" })).toBeVisible();
  // Closing the window keeps the step; coming back lands on the same place.
  await page.reload();
  await step(page, 4, "Account");
  await page.getByRole("button", { name: "Back" }).click();
  await step(page, 3, "Preview");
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
  await page.getByRole("button", { name: /Review 2 contributions/ }).click();

  await page.getByRole("button", { name: "Decide later" }).click();
  await page.getByRole("button", { name: "Not a contribution" }).click();
  await expect(page.getByText("Nothing to review")).toBeVisible();

  await page.getByRole("button", { name: /1 to decide later/ }).click();
  await page.getByRole("button", { name: "Review now" }).click();
  await expect(page.getByRole("button", { name: "Add to my catalog" })).toBeVisible();
  await page.getByRole("button", { name: "Decide later" }).click();

  await page.getByRole("button", { name: /1 skipped/ }).click();
  await page.getByRole("button", { name: "Bring it back" }).click();
  await expect(page.getByRole("button", { name: "Add to my catalog" })).toBeVisible();
});

test("header links reach Example, Discover and Try it on a phone @mobile", async ({ page }) => {
  const nav = page.locator("nav[aria-label^='Main']:visible");
  for (const [name, url] of [
    ["Discover", /\/discover/],
    ["Try it", /\/try/],
    ["Example", /\/u\/demo/],
  ] as const) {
    await page.goto("/");
    await nav.getByRole("link", { name, exact: true }).click();
    await expect(page).toHaveURL(url);
  }
});

test("the old start page leads to step 1", async ({ page }) => {
  await page.goto("/create");
  await expect(page).toHaveURL(/\/try$/);
  await expect(page.getByRole("heading", { name: "Where do you share your work?" })).toBeVisible();
});

test("sign-up shows Google and the form together, not piece by piece", async ({ page }) => {
  await page.goto("/sign-up");
  await expect(page.getByLabel("Email")).toBeVisible();
  // Google (deployed environments only) is in the same render as the form: when the form is there, so is its button.
  const google = await page.getByRole("button", { name: "Continue with Google" }).count();
  expect(await page.getByText("or use your email").count()).toBe(google);
});

test("trial to account: sign up inside the window, publish, everything saved at once", async ({ page }) => {
  const email = `e2e-trial-${Date.now()}@example.com`;
  const slug = `e2e-t-${Date.now().toString(36)}`;
  await page.route("**/api/import", (route) => route.fulfill({ json: IMPORT_FIXTURE }));

  await page.goto("/try");
  await page.getByLabel("GitHub username").fill("noa");
  await page.getByRole("button", { name: "Find my contributions" }).click();
  await page.getByRole("button", { name: /Review 2 contributions/ }).click();
  await page.getByRole("button", { name: "Add to my catalog" }).click();
  await page.getByRole("button", { name: "Not a contribution" }).click();
  await page.getByRole("button", { name: "Continue" }).click();
  await page.getByLabel("Your name").fill("Trial Person");
  await page.getByRole("button", { name: /save it with a free account/ }).click();

  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(randomBytes(12).toString("base64"));
  await page.getByRole("button", { name: "Create account" }).click();

  // Same window, last step: no second sign-up screen, the trial's name is already there.
  await step(page, 5, "Publish");
  // The name typed in step 3 is carried over: it is shown, not asked again.
  await expect(page.getByLabel("Your name")).toHaveCount(0);
  await expect(page.getByText("Trial Person")).toBeVisible();
  await page.getByLabel("Where are you based?").selectOption(COUNTRY);
  await page.getByLabel("Short bio (optional)").fill("I build queues.");
  await page.getByLabel("Communities and programs (optional)").fill("Python Madrid");
  await page.getByLabel("Profile address").fill(slug);
  await page.getByRole("button", { name: "Publish my profile" }).click();
  await expect(page.getByRole("heading", { name: "You're live" })).toBeVisible();
  expect(await page.evaluate(() => localStorage.getItem("giveback-sandbox-v1"))).toBeNull();
  await page.getByRole("button", { name: "Open my workspace" }).click();
  // The workspace opens on Contributions, not on the profile form.
  await expect(page).toHaveURL(/\/dashboard\/contributions/);

  // No leftover "save your trial" banner: it was saved before the workspace opened.
  await expect(page.getByText(/from your trial in this browser/)).toHaveCount(0);
  await tab(page, "Contributions");
  await expect(page.getByText("queue kit", { exact: true })).toBeVisible();

  // Signed in, the trial is not for you: /try goes to the workspace.
  await page.goto("/try");
  await expect(page).toHaveURL(/\/dashboard/);

  await deleteAccount(page);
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

  // The name given at sign-up is carried over, not asked again; the country is required.
  await expect(page.getByLabel("Your name")).toHaveCount(0);
  await page.getByRole("button", { name: "Create my profile" }).click();
  await expect(page.getByText("Choose your country.")).toBeVisible();
  await page.getByLabel("Where are you based?").selectOption(COUNTRY);
  await page.getByLabel("Profile address").fill(slug);
  await page.getByRole("button", { name: "Create my profile" }).click();
  await page.getByRole("button", { name: "Open my workspace" }).click();
  await expect(page).toHaveURL(/\/dashboard\/contributions/);
  await tab(page, "My page");
  await expect(page).toHaveURL(/\/dashboard\/page/);
  await expect(page.getByRole("heading", { name: /Profile \d+% complete/ })).toBeVisible();
  await expect(page.getByText("Your page: Private")).toBeVisible();

  await tab(page, "Contributions");
  await addTalk(page, talk);

  const anonymous = await browser.newContext();
  const visitor = await anonymous.newPage();
  expect((await visitor.goto(`/u/${slug}`))?.status()).toBe(404);

  await page.goto("/dashboard/settings");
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

  await deleteAccount(page);

  await page.goto("/sign-in");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
  await expect(page.getByText("That email and password don't match.")).toBeVisible();
});
