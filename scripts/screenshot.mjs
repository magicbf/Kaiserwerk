// Takes UI screenshots of the running dev server with the installed Microsoft Edge.
// Usage: node scripts/screenshot.mjs [out-dir]   (needs `npm run dev` running)
import { chromium } from "playwright-core";
import fs from "node:fs";

const out = process.argv[2] ?? "docs/screenshots";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch({ channel: "msedge", args: ["--use-angle=d3d11", "--ignore-gpu-blocklist"] });
const page = await browser.newPage({ viewport: { width: 1600, height: 900 }, deviceScaleFactor: 2 });
const nav = (label) => page.getByRole("button", { name: label, exact: false }).first().click();
const shot = async (name) => {
  await page.waitForTimeout(800);
  await page.screenshot({ path: `${out}/${name}.png` });
  console.log("saved", `${out}/${name}.png`);
};

await page.goto("http://localhost:1420/");
await page.waitForSelector(".mapstage canvas", { timeout: 60000 });
await page.waitForTimeout(2500);
await shot("01-map-political");

// Select a state on the State map.
await page.locator(".nav-item", { hasText: "States" }).click();
await page.waitForTimeout(1500);
await page.getByPlaceholder("Find state").fill("Brandenburg");
await page.locator(".searchbox .results button").first().click();
await shot("02-states-brandenburg");

await page.locator(".nav-item", { hasText: "Countries" }).click();
await page.waitForTimeout(1200);
await page.getByPlaceholder("Find state").fill("France");
await page.locator(".searchbox .results button").first().click();
await shot("03-country-france");

await page.locator(".nav-item", { hasText: "Map & provinces" }).click();
await page.waitForTimeout(1200);
await page.getByRole("button", { name: "Terrain" }).click();
await shot("04-map-terrain");

await page.locator(".nav-item", { hasText: "Game & DLCs" }).click();
await shot("05-game-dlcs");

await browser.close();
