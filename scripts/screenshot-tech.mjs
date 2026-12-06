// Screenshot of the technology editor (infantry folder, one technology selected).
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:1421/";
const out = process.argv[3] ?? "docs/screenshots/09-technology.png";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(url);
await page.locator(".nav-item", { hasText: "Technology & research" }).click();
await page.locator(".tnode").first().waitFor({ timeout: 60000 }).catch(async () => { await page.screenshot({ path: out }); console.log(await page.locator(".focusstage").innerText()); process.exit(1); });
await page.waitForTimeout(1500);
// Select a technology that is on screen (prefer one with a name like "Improved ...").
const stage = await page.locator(".focussvg").boundingBox();
const nodes = page.locator(".tnode");
let pick = null;
for (let i = 0, n = await nodes.count(); i < n; i++) {
  const b = await nodes.nth(i).boundingBox();
  if (!b || b.y < stage.y + 40 || b.y + b.height > stage.y + stage.height - 60 || b.x < stage.x || b.x + b.width > stage.x + stage.width) continue;
  const t = (await nodes.nth(i).textContent()) ?? "";
  if (!pick || /Improved/.test(t)) pick = b;
  if (/Improved/.test(t)) break;
}
if (pick) await page.mouse.click(pick.x + pick.width / 2, pick.y + pick.height / 2);
await page.waitForTimeout(1000);
await page.screenshot({ path: out });
console.log("ok");
await browser.close();
