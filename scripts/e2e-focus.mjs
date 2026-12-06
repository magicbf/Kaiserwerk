// End-to-end check of the focus editor. Needs a dev server on :1421 started with KW_MOD_ROOT set to a scratch folder (it creates a mod there).
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
const name = `Focus E2E ${Date.now() % 100000}`;
await page.getByPlaceholder("Der Grosse Krieg").fill(name);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
await page.locator(".nav-item", { hasText: "Focus trees" }).click();
await page.getByPlaceholder("Find a tree file").fill("germany");
await page.locator(".files button").first().click();
await page.waitForTimeout(2500);
const svg = page.locator(".focussvg");
const box = await svg.boundingBox();
await page.mouse.move(box.x + box.width * 0.5, box.y + 80);
for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -250);
await page.waitForTimeout(500);
const nodes = page.locator(".fnode .ficon");
let picked = null;
for (let i = 0, n = await nodes.count(); i < n; i++) {
  const b = await nodes.nth(i).boundingBox();
  if (b && b.x > box.x + box.width * 0.4 && b.x < box.x + box.width * 0.6 && b.y > box.y + 150 && b.y < box.y + box.height - 200) { picked = b; break; }
}
await page.mouse.click(picked.x + picked.width / 2, picked.y + picked.height / 2);
await page.waitForTimeout(500);
const id = await page.locator(".inspector .sub.mono").textContent();
console.log("selected", id);
const cost = page.locator(".numgrid label", { hasText: "Cost" }).locator("input");
await cost.fill("9");
await cost.press("Enter");
await page.waitForTimeout(500);
// drag the node one step right
await page.mouse.move(picked.x + picked.width / 2, picked.y + picked.height / 2);
await page.mouse.down();
await page.mouse.move(picked.x + picked.width / 2 + 40, picked.y + picked.height / 2, { steps: 5 });
await page.mouse.move(picked.x + picked.width / 2 + 75, picked.y + picked.height / 2, { steps: 5 });
await page.mouse.up();
await page.waitForTimeout(500);
await page.getByRole("button", { name: /Add child focus/ }).click();
await page.waitForTimeout(800);
console.log("new selected", await page.locator(".inspector .sub.mono").textContent());
await page.locator(".inspector h2 input").fill("Kaiserwerk Test Focus");
await page.locator(".inspector h2 input").press("Enter");
await page.waitForTimeout(300);
console.log("undo label", await page.locator(".topbar button[title^='Undo']").getAttribute("title"));
await page.keyboard.press("Control+s");
await page.waitForTimeout(1500);
console.log("mod", name);
await browser.close();
