// Screenshot of the state editor. Run against a dev server started with KW_MOD_ROOT set to a
// scratch folder (it creates a mod there): node scripts/screenshot-editor.mjs <url> [out-dir]
import { chromium } from "playwright-core";
import fs from "node:fs";

const url = process.argv[2] ?? "http://localhost:1421/";
const out = process.argv[3] ?? "docs/screenshots";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
await page.goto(url);
await page.locator(".nav-item", { hasText: "Overview" }).click();
await page.getByPlaceholder("Der Grosse Krieg").fill(`Demo ${Date.now() % 100000}`);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
await page.locator(".nav-item", { hasText: "States" }).click();
await page.waitForSelector(".mapstage canvas", { timeout: 60000 });
await page.waitForTimeout(2500);
await page.getByPlaceholder("Find state").fill("Brandenburg");
await page.locator(".searchbox .results button").first().click();
await page.waitForTimeout(800);
const owner = page.locator(".inspector .field", { hasText: "Owner" }).locator("input");
await owner.fill("POL");
await owner.press("Enter");
await page.waitForTimeout(800);
await page.getByRole("button", { name: "Political" }).click();
await page.waitForTimeout(1000);
await page.screenshot({ path: `${out}/06-state-editor.png` });
console.log("saved", `${out}/06-state-editor.png`);
await browser.close();
