// Creates a country with an uploaded flag picture; run against :1421 with KW_MOD_ROOT set to a scratch folder.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
await page.getByPlaceholder("Der Grosse Krieg").fill(`Flag E2E ${Date.now() % 100000}`);
await page.getByRole("button", { name: "Create mod" }).click();
await page.waitForTimeout(1500);
await page.locator(".nav-item", { hasText: "New country" }).click();
await page.waitForTimeout(3000);
await page.getByPlaceholder("KWR").fill("FLP");
await page.getByPlaceholder("Kaiserreich of Rhineland").fill("Flag Pic Land");
await page.locator(".field", { hasText: "Adjective" }).locator("input").fill("Flaggish");
const dataUrl = await page.evaluate(() => {
  const c = document.createElement("canvas"); c.width = 300; c.height = 200;
  const x = c.getContext("2d"); x.fillStyle = "#c33"; x.fillRect(0, 0, 300, 200); x.fillStyle = "#fd0"; x.fillRect(100, 0, 100, 200);
  return c.toDataURL("image/png");
});
await page.locator('input[type=file]').setInputFiles({ name: "f.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") });
await page.waitForTimeout(600);
await page.screenshot({ path: "docs/screenshots/13-flag-picture.png" });
await page.locator("button.btn.primary", { hasText: /Create/ }).last().click();
await page.waitForTimeout(1500);
console.log("done:", await page.locator("body").innerText().then((t) => /unsaved changes/.test(t)));
await page.keyboard.press("Control+s");
await page.waitForTimeout(1500);
await browser.close();
