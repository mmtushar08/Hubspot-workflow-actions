#!/usr/bin/env node
/**
 * Fetches full content from HubSpot docs pages using Puppeteer
 * and saves each page as a markdown file under docs/hubl/
 *
 * Setup:
 *   npm install puppeteer
 *
 * Usage:
 *   node scripts/fetch-docs-content.js
 */

const puppeteer = require("puppeteer");
const fs = require("fs");
const path = require("path");

const URLS = [
  "https://developers.hubspot.com/docs",
  "https://developers.hubspot.com/docs/getting-started/account-types",
  "https://developers.hubspot.com/docs/cms/start-building/introduction/overview",
  "https://developers.hubspot.com/docs/cms/start-building/introduction/developer-environment/design-manager",
  "https://developers.hubspot.com/docs/cms/start-building/introduction/developer-environment/creating-an-efficient-development-workflow",
  "https://developers.hubspot.com/docs/cms/start-building/introduction/react-plus-hubl/react-plus-hubl-quickstart",
  "https://developers.hubspot.com/docs/cms/start-building/building-blocks/overview",
  "https://developers.hubspot.com/docs/cms/start-building/building-blocks/templates/overview",
  "https://developers.hubspot.com/docs/cms/start-building/building-blocks/templates/blog",
  "https://developers.hubspot.com/docs/cms/start-building/building-blocks/templates/email-template-markup",
  "https://developers.hubspot.com/docs/cms/start-building/building-blocks/modules/default-email-modules",
  "https://developers.hubspot.com/docs/cms/start-building/building-blocks/modules/hide-modules-and-sections",
  "https://developers.hubspot.com/docs/cms/start-building/features/data-driven-content/crm-objects",
  "https://developers.hubspot.com/docs/cms/start-building/features/data-driven-content/hubdb/overview",
  "https://developers.hubspot.com/docs/cms/start-building/features/memberships/overview",
  "https://developers.hubspot.com/docs/cms/start-building/features/multi-language-content",
  "https://developers.hubspot.com/docs/cms/start-building/features/serverless-functions/overview",
  "https://developers.hubspot.com/docs/cms/reference/hubl/overview",
  "https://developers.hubspot.com/docs/cms/reference/hubl/variables",
  "https://developers.hubspot.com/docs/cms/reference/hubl/variables-macros-syntax",
  "https://developers.hubspot.com/docs/cms/reference/hubl/filters",
  "https://developers.hubspot.com/docs/cms/reference/hubl/functions",
  "https://developers.hubspot.com/docs/cms/reference/hubl/if-statements",
  "https://developers.hubspot.com/docs/cms/reference/hubl/loops",
  "https://developers.hubspot.com/docs/cms/reference/hubl/tags/standard-tags",
  "https://developers.hubspot.com/docs/cms/reference/fields/module-theme-fields",
  "https://developers.hubspot.com/docs/cms/reference/modules/default-modules",
  "https://developers.hubspot.com/docs/cms/best-practices/testing-staging-performance/overview",
  "https://developers.hubspot.com/docs/developer-tooling/local-development/hubspot-cli/install-the-cli",
  "https://developers.hubspot.com/docs/developer-tooling/local-development/hubspot-cli/reference",
];

// Convert URL to a safe filename
function urlToFilename(url) {
  return (
    url
      .replace("https://developers.hubspot.com/docs/", "")
      .replace(/\//g, "__")
      .replace(/[^a-z0-9_-]/gi, "-") + ".md"
  );
}

// Convert headings, code blocks, and paragraphs to markdown
function htmlToMarkdown(page) {
  return page.evaluate(() => {
    // Try common content selectors for HubSpot docs
    const selectors = [
      "article",
      "main",
      "[class*='content']",
      "[class*='article']",
      "[class*='doc']",
      "body",
    ];

    let container = null;
    for (const sel of selectors) {
      const el = document.querySelector(sel);
      if (el) {
        container = el;
        break;
      }
    }

    if (!container) return "";

    // Remove nav, sidebar, footer, header, script, style
    const remove = container.querySelectorAll(
      "nav, header, footer, aside, script, style, [class*='sidebar'], [class*='nav'], [class*='feedback'], [class*='breadcrumb'], [class*='cookie'], [class*='banner'], button"
    );
    remove.forEach((el) => el.remove());

    function nodeToMarkdown(node, depth) {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.textContent;
      }

      if (node.nodeType !== Node.ELEMENT_NODE) return "";

      const tag = node.tagName.toLowerCase();
      const children = () =>
        Array.from(node.childNodes)
          .map((n) => nodeToMarkdown(n, depth + 1))
          .join("");

      switch (tag) {
        case "h1": return `\n# ${children()}\n`;
        case "h2": return `\n## ${children()}\n`;
        case "h3": return `\n### ${children()}\n`;
        case "h4": return `\n#### ${children()}\n`;
        case "h5": return `\n##### ${children()}\n`;
        case "p":  return `\n${children()}\n`;
        case "li": return `\n- ${children()}`;
        case "ul":
        case "ol": return `\n${children()}\n`;
        case "a": {
          const href = node.getAttribute("href") || "";
          const text = children().trim();
          if (!text) return "";
          if (href.startsWith("http") || href.startsWith("/"))
            return `[${text}](${href})`;
          return text;
        }
        case "strong":
        case "b": return `**${children()}**`;
        case "em":
        case "i": return `*${children()}*`;
        case "code": {
          const parent = node.parentElement?.tagName?.toLowerCase();
          if (parent === "pre") return children();
          return `\`${children()}\``;
        }
        case "pre": return `\n\`\`\`\n${children()}\n\`\`\`\n`;
        case "blockquote": return `\n> ${children()}\n`;
        case "hr": return `\n---\n`;
        case "br": return `\n`;
        case "table": return `\n${children()}\n`;
        case "thead":
        case "tbody":
        case "tr": return `${children()}\n`;
        case "th": return `| **${children().trim()}** `;
        case "td": return `| ${children().trim()} `;
        default: return children();
      }
    }

    return nodeToMarkdown(container, 0)
      .replace(/\n{3,}/g, "\n\n") // collapse excessive blank lines
      .trim();
  });
}

async function fetchPage(browser, url, outDir) {
  const page = await browser.newPage();

  // Mimic a real browser
  await page.setUserAgent(
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
  );
  await page.setExtraHTTPHeaders({
    "Accept-Language": "en-US,en;q=0.9",
  });

  try {
    await page.goto(url, { waitUntil: "networkidle2", timeout: 30000 });

    // Wait a moment for any lazy-loaded content
    await new Promise((r) => setTimeout(r, 1500));

    const title = await page.title();
    const markdown = await htmlToMarkdown(page);

    const filename = urlToFilename(url);
    const header = `# ${title}\n\nSource: ${url}\n\n---\n\n`;
    fs.writeFileSync(path.join(outDir, filename), header + markdown, "utf8");

    console.log(`✓ ${filename}`);
  } catch (err) {
    console.error(`✗ ${url} — ${err.message}`);
  } finally {
    await page.close();
  }
}

async function main() {
  const outDir = path.join(__dirname, "..", "docs", "hubl");
  fs.mkdirSync(outDir, { recursive: true });

  console.log(`Fetching ${URLS.length} pages into docs/hubl/\n`);

  const browser = await puppeteer.launch({
    headless: "new",
    args: ["--no-sandbox", "--disable-setuid-sandbox"],
  });

  // Process in batches of 5 to avoid overloading
  const BATCH = 5;
  for (let i = 0; i < URLS.length; i += BATCH) {
    const batch = URLS.slice(i, i + BATCH);
    await Promise.all(batch.map((url) => fetchPage(browser, url, outDir)));
  }

  await browser.close();

  const files = fs.readdirSync(outDir);
  console.log(`\nDone! ${files.length} files saved to docs/hubl/`);
  console.log(
    "\nTo use with Claude, paste the content of any file or share the folder."
  );
}

main().catch((err) => {
  console.error("Fatal:", err.message);
  process.exit(1);
});
