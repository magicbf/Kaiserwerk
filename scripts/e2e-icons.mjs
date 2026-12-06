// End-to-end check of the picture picker: makes a focus icon from a symbol and from an uploaded picture.
// Needs a dev server on :1421 started with KW_MOD_ROOT set to a scratch folder.
import { chromium } from "playwright-core";
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 1000 } });
page.on("pageerror", (e) => console.log("PAGEERROR", e.message));
await page.goto("http://localhost:1421/");
await page.locator(".nav-item", { hasText: "Overview" }).click();
const name = `Icons E2E ${Date.now() % 100000}`;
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
await page.getByRole("button", { name: /Add child focus/ }).click();
await page.waitForTimeout(800);
console.log("new", await page.locator(".inspector .sub.mono").textContent());

// 1) a game icon found by search
await page.getByRole("button", { name: /Change/ }).click();
await page.getByPlaceholder(/Search/).fill("navy");
await page.waitForTimeout(2500);
await page.screenshot({ path: process.argv[2] ? process.argv[2].replace(".png", "-browse.png") : "docs/screenshots/12-icon-browse.png" });

// 2) a made icon with an uploaded picture
await page.getByRole("button", { name: "Make your own" }).click();
const dataUrl = await page.evaluate(() => {
  const c = document.createElement("canvas");
  c.width = 400; c.height = 300;
  const x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 400, 300);
  g.addColorStop(0, "#2a6"); g.addColorStop(1, "#e84");
  x.fillStyle = g; x.fillRect(0, 0, 400, 300);
  x.fillStyle = "#fff"; x.beginPath(); x.arc(200, 150, 80, 0, 7); x.fill();
  return c.toDataURL("image/png");
});
await page.locator('.iconpicker input[type=file]').setInputFiles({ name: "test.png", mimeType: "image/png", buffer: Buffer.from(dataUrl.split(",")[1], "base64") });
await page.locator(".iconpicker label", { hasText: "Name" }).first().locator("input").fill("Kaiserwerk Test");
await page.locator(".symcell[title='Industry']").click();
await page.waitForTimeout(600);
await page.screenshot({ path: process.argv[2] ?? "docs/screenshots/12-icon-maker.png" });
await page.getByRole("button", { name: "Use this icon" }).click();
await page.waitForTimeout(1500);
console.log("icon field", await page.locator(".inspector .field", { hasText: "Icon" }).locator("input").first().inputValue());
console.log("thumb", await page.locator(".iconthumb").count());
await page.keyboard.press("Control+s");
await page.waitForTimeout(1500);
console.log("mod", name);
await browser.close();
