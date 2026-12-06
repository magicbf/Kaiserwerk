// End-to-end check of the validator. Needs a dev server on :1421 started with KW_MOD_ROOT set to a scratch
// folder, and that same folder as the first argument: it creates a mod there and drops broken files into it.
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright-core";
const root = process.argv[2];
if (!root) throw new Error("usage: node scripts/e2e-validator.mjs <KW_MOD_ROOT> [screenshot.png]");
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
const name = `Validator E2E ${Date.now() % 100000}`;
await page.getByPlaceholder("Der Grosse Krieg").fill(name);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
const dir = path.join(root, name.toLowerCase().replace(/[^a-z0-9]+/g, "_"));
const put = (rel, text) => {
  fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
  fs.writeFileSync(path.join(dir, rel), text);
};
put("localisation/english/broken_l_english.yml", 'l_english:\n KW_A:0 "fine"\n KW_B:0 no quotes\n');
put("common/national_focus/kw_test.txt", "focus_tree = {\n\tid = kw_tree\n\tfocus = {\n\t\tid = KW_one\n\t\ticon = GFX_goal_generic_political_pressure\n\t\tprerequisite = { focus = KW_missing }\n\t\tx = 1\n\t\ty = 0\n\t}\n");
put("history/states/9999-kw.txt", "state = {\n\tid = 9999\n\tname = \"STATE_9999\"\n\tmanpower = 1000\n\tstate_category = town\n\thistory = { owner = QQQ }\n\tprovinces = { 6521 }\n}\n");
await page.reload();
await page.waitForTimeout(2500);
await page.locator(".nav-item", { hasText: "Validator" }).click();
await page.locator(".vstat").first().waitFor();
await page.waitForFunction(() => !document.querySelector(".vstat b")?.textContent?.includes("…"), null, { timeout: 120000 });
await page.waitForTimeout(1500);
console.log((await page.locator(".vstat").allInnerTexts()).join(" | "));
for (const t of await page.locator(".vfile").allInnerTexts()) console.log("---\n" + t);
if (process.argv[3]) await page.screenshot({ path: process.argv[3] });
await browser.close();
