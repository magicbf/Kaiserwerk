// Screenshot of the technology editor (infantry folder, one technology selected).
import { chromium } from "playwright-core";
const url = process.argv[2] ?? "http://localhost:1421/";
const out = process.argv[3] ?? "docs/screenshots/09-technology.png";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
page.on("pageerror", (e) => console.log("pageerror", e.message));
await page.goto(url);
await page.locator(".nav-item", { hasText: "Technology & research" }).click();
await page.locator(".tnode").first().waitFor({ timeout: 20000 }).catch(async () => { await page.screenshot({ path: out }); console.log(await page.locator(".focusstage").innerText()); process.exit(1); });
await page.waitForTimeout(1500);
const node = page.locator(".tnode", { hasText: "Improved Infantry Weapons" }).first();
if (await node.count()) await node.locator(".tbox").click();
await page.waitForTimeout(1000);
await page.screenshot({ path: out });
console.log("ok");
await browser.close();
