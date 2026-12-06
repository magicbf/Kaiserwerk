// Equipment <-> technology <-> unit wiring through the real screens. Needs :1421 + KW_MOD_ROOT.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
await page.getByPlaceholder("Der Grosse Krieg").fill(`Wire E2E ${Date.now() % 100000}`);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
// 1. equipment line
await page.locator(".nav-item", { hasText: "Equipment" }).click();
await page.waitForTimeout(2500);
await page.getByPlaceholder(/Search/).fill("infantry_equipment_1");
await page.waitForTimeout(800);
await page.locator(".donor").first().click();
await page.getByRole("button", { name: /Make my own version/ }).click();
await page.waitForTimeout(600);
// 2. a technology that unlocks it, made in the technology wizard (typed id comes from the suggestion list)
await page.locator(".nav-item", { hasText: "Technology & research" }).click();
await page.locator(".tnode").first().waitFor({ timeout: 60000 });
await page.getByRole("button", { name: "New technology" }).first().click();
await page.getByPlaceholder("Improved Rifles").fill("Kaiserwerk Rifles");
await page.getByPlaceholder("infantry_weapons1").fill("infantry_weapons");
await page.getByPlaceholder("infantry_equipment_3").fill("kw_infantry_equipment_i_1");
await page.getByRole("button", { name: "Create technology" }).click();
await page.waitForTimeout(1200);
// 3. the equipment page now shows the technology as its unlock
await page.locator(".nav-item", { hasText: "Equipment" }).click();
await page.waitForTimeout(1000);
await page.locator(".donor", { hasText: "Kaiserwerk" }).last().click().catch(() => {});
console.log("unlock pills:", await page.locator(".pill.selectable.on").allInnerTexts());
// 4. validator: equipment is reachable now
await page.locator(".nav-item", { hasText: "Validator" }).click();
await page.waitForTimeout(3500);
console.log("issues:", await page.locator(".vissue").allInnerTexts().then((a) => a.map((t) => t.split("\n")[0]).join(" || ")));
await browser.close();
