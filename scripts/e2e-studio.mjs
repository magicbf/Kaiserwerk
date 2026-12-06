// Portrait studio: open it, randomise, screenshot, export into a scratch mod. Needs :1421 with KW_MOD_ROOT.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1500, height: 950 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
page.on("console", (m) => m.type() === "error" && console.log("CONSOLE", m.text()));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
await page.getByPlaceholder("Der Grosse Krieg").fill(`Studio E2E ${Date.now() % 100000}`);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
await page.locator(".nav-item", { hasText: "Characters" }).click();
await page.waitForTimeout(3000);
await page.getByPlaceholder("Find a country").fill("Germany");
await page.locator(".charcountrylist button", { hasText: /GER$/ }).first().click();
await page.waitForTimeout(1000);
await page.getByRole("button", { name: /New character/ }).click();
await page.getByPlaceholder("First Last").fill("Karl Studio");
await page.getByRole("button", { name: /Portrait studio/ }).click();
await page.waitForTimeout(1200);
await page.screenshot({ path: "docs/screenshots/15-portrait-studio.png" });
for (let i = 0; i < 3; i++) {
  await page.getByRole("button", { name: /Randomise unlocked/ }).click();
  await page.waitForTimeout(500);
  await page.screenshot({ path: `docs/screenshots/15-portrait-studio-r${i}.png`, clip: { x: 300, y: 130, width: 260, height: 400 } });
}
await page.getByRole("button", { name: "Use this portrait" }).click();
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Add to my mod" }).click();
await page.waitForTimeout(800);
await page.keyboard.press("Control+s");
await page.waitForTimeout(1500);
await browser.close();
