#!/usr/bin/env node
/**
 * Extracts all sidebar/navigation links from a HubSpot docs page.
 *
 * Usage:
 *   node scripts/extract-docs-urls.js
 *   node scripts/extract-docs-urls.js https://developers.hubspot.com/docs/cms/hubl/intro
 *
 * Output: prints one URL per line (also saves to docs-urls.txt)
 *
 * NOTE: HubSpot docs are partially JS-rendered. If you get few results,
 * install puppeteer and run with: USE_PUPPETEER=1 node scripts/extract-docs-urls.js
 */

const https = require("https");
const fs = require("fs");
const path = require("path");

const BASE_URL = "https://developers.hubspot.com";
const START_URL =
  process.argv[2] ||
  "https://developers.hubspot.com/docs/cms/start-building/introduction/overview";

function fetch(url) {
  return new Promise((resolve, reject) => {
    const options = {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 Chrome/120 Safari/537.36",
        Accept:
          "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.5",
      },
    };

    const req = https.get(url, options, (res) => {
      if (res.statusCode >= 300 && res.statusCode < 400 && res.headers.location) {
        return fetch(res.headers.location).then(resolve).catch(reject);
      }
      let data = "";
      res.on("data", (chunk) => (data += chunk));
      res.on("end", () => resolve(data));
    });

    req.on("error", reject);
    req.setTimeout(15000, () => {
      req.destroy();
      reject(new Error("Request timed out"));
    });
  });
}

function extractLinks(html, pageUrl) {
  const seen = new Set();
  const results = [];

  // Extract all hrefs
  const hrefPattern = /href="([^"]+)"/g;
  let match;

  while ((match = hrefPattern.exec(html)) !== null) {
    let href = match[1];

    // Skip anchors-only, mailto, external non-hubspot links, assets
    if (
      href.startsWith("#") ||
      href.startsWith("mailto:") ||
      href.startsWith("javascript:") ||
      /\.(png|jpg|svg|css|js|ico|woff)/.test(href)
    ) {
      continue;
    }

    // Resolve relative paths
    if (href.startsWith("/")) {
      href = BASE_URL + href;
    } else if (!href.startsWith("http")) {
      continue;
    }

    // Keep only HubSpot developer docs links
    if (!href.includes("developers.hubspot.com/docs")) {
      continue;
    }

    // Strip query params and hash
    href = href.split("?")[0].split("#")[0];

    if (!seen.has(href)) {
      seen.add(href);
      results.push(href);
    }
  }

  return results;
}

async function usePuppeteer(url) {
  try {
    const puppeteer = require("puppeteer");
    console.error("Using Puppeteer for JS-rendered content...");

    const browser = await puppeteer.launch({ headless: "new" });
    const page = await browser.newPage();
    await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });

    // Wait for sidebar nav to render
    await page.waitForSelector("nav, [class*='sidebar'], [class*='nav']", {
      timeout: 10000,
    }).catch(() => {});

    const html = await page.content();
    await browser.close();
    return html;
  } catch (e) {
    if (e.code === "MODULE_NOT_FOUND") {
      throw new Error(
        "Puppeteer not installed. Run: npm install puppeteer\nOr use without USE_PUPPETEER=1 for basic fetch."
      );
    }
    throw e;
  }
}

async function main() {
  console.error(`Fetching: ${START_URL}\n`);

  let html;
  if (process.env.USE_PUPPETEER === "1") {
    html = await usePuppeteer(START_URL);
  } else {
    html = await fetch(START_URL);
  }

  const links = extractLinks(html, START_URL);

  if (links.length === 0) {
    console.error(
      "No doc links found in raw HTML (page may be JS-rendered).\n" +
        "Try: USE_PUPPETEER=1 node scripts/extract-docs-urls.js\n" +
        "(First run: npm install puppeteer)"
    );
    process.exit(1);
  }

  // Sort and deduplicate
  links.sort();

  const outFile = path.join(__dirname, "..", "docs-urls.txt");
  fs.writeFileSync(outFile, links.join("\n") + "\n");

  console.error(`Found ${links.length} doc URLs. Saved to docs-urls.txt\n`);
  console.log(links.join("\n"));
}

main().catch((err) => {
  console.error("Error:", err.message);
  process.exit(1);
});
