// End-to-end check of the click-built effects. Needs a dev server on :1421 with KW_MOD_ROOT set to a scratch folder.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
const name = `Builder E2E ${Date.now() % 100000}`;
await page.getByPlaceholder("Der Grosse Krieg").fill(name);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
await page.locator(".nav-item", { hasText: "Focus trees" }).click();
await page.getByPlaceholder("Find a tree file").fill("germany");
await page.locator(".files button").first().click();
await page.waitForTimeout(2500);
const box = await page.locator(".focussvg").boundingBox();
await page.mouse.move(box.x + box.width * 0.5, box.y + 80);
for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -250);
await page.waitForTimeout(500);
const nodes = page.locator(".fnode .ficon");
for (let i = 0, n = await nodes.count(); i < n; i++) {
  const b = await nodes.nth(i).boundingBox();
  if (b && b.x > box.x + box.width * 0.4 && b.x < box.x + box.width * 0.6 && b.y > box.y + 150 && b.y < box.y + box.height - 200) {
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    break;
  }
}
await page.waitForTimeout(600);
console.log("selected", await page.locator(".inspector .sub.mono").textContent());
await page.getByRole("button", { name: /Add child focus/ }).click(); // a fresh focus has a simple reward, so it opens in the builder
await page.waitForTimeout(800);
console.log("new", await page.locator(".inspector .sub.mono").textContent());
const reward = page.locator(".inspector section", { hasText: "Completion reward" });
await reward.getByRole("button", { name: /Add an effect/ }).click();
await reward.getByPlaceholder("Search…").fill("political power");
await reward.locator(".sb-item", { hasText: "Add political power" }).click();
await reward.getByRole("button", { name: /Add an effect/ }).click();
await reward.getByPlaceholder("Search…").fill("popularity");
await reward.locator(".sb-item", { hasText: "party popularity" }).click();
await page.waitForTimeout(500);
await reward.locator(".sb-row", { hasText: "Add political power" }).first().locator("input").fill("75");
await reward.locator(".sb-row", { hasText: "Add political power" }).first().locator("input").press("Enter");
await page.waitForTimeout(500);
await reward.getByRole("button", { name: /Add an effect/ }).click();
await reward.locator(".sb-item", { hasText: "If…" }).click();
await page.waitForTimeout(400);
await page.screenshot({ path: process.argv[2] ?? "docs/screenshots/11-script-builder.png" });
await page.keyboard.press("Control+s");
await page.waitForTimeout(1500);
console.log("mod", name);
await browser.close();
