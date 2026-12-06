// Screenshot of the focus tree editor (German tree, one focus selected).
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:1421/";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
await page.goto(url);
await page.locator(".nav-item", { hasText: "Focus trees" }).click();
await page.getByPlaceholder("Find a tree file").fill("germany");
await page.locator(".files button").first().click();
await page.waitForTimeout(2500);
const svg = page.locator(".focussvg");
const box = await svg.boundingBox();
// Zoom in around the top middle of the tree, then select a focus that is on screen.
await page.mouse.move(box.x + box.width * 0.5, box.y + 80);
for (let i = 0; i < 4; i++) await page.mouse.wheel(0, -250);
await page.waitForTimeout(600);
const nodes = page.locator(".fnode .ficon");
for (let i = 0, n = await nodes.count(); i < n; i++) {
  const b = await nodes.nth(i).boundingBox();
  if (b && b.x > box.x + box.width * 0.4 && b.x < box.x + box.width * 0.6 && b.y > box.y + 150 && b.y < box.y + box.height - 100) {
    await page.mouse.click(b.x + b.width / 2, b.y + b.height / 2);
    break;
  }
}
await page.waitForTimeout(1200);
await page.screenshot({ path: "docs/screenshots/08-focus-tree.png" });
console.log("ok");
await browser.close();
