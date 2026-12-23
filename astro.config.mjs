import { defineConfig } from "astro/config";
import mdx from "@astrojs/mdx";
import { unified } from "@astrojs/markdown-remark";
import sitemap from "@astrojs/sitemap";
import tailwindcss from "@tailwindcss/vite";
import { transformerStyleToClass } from "@shikijs/transformers";

// Shiki paints tokens with inline style attributes, which the site CSP blocks
// via style-src-attr 'none'. This moves the palette into classes instead. One
// instance for the whole build so the class registry dedupes across pages.
const shikiStyleToClass = transformerStyleToClass();

function accessibleCodeBlocks() {
  return tree => {
    const visit = node => {
      if (node?.type === "element" && node.tagName === "pre") {
        node.properties = {
          ...node.properties,
          "aria-label": "Code example",
          tabindex: 0,
        };
      }

      for (const child of node?.children ?? []) visit(child);
    };

    visit(tree);
  };
}

// Emits the rules for the classes above. Runs after highlighting, so the
// registry already holds every class this page uses.
function shikiPaletteStyles() {
  return tree => {
    let hasCodeBlock = false;
    const visit = node => {
      if (node?.type === "element" && node.tagName === "pre") {
        hasCodeBlock = true;
      }

      for (const child of node?.children ?? []) visit(child);
    };

    visit(tree);
    if (!hasCodeBlock) return;

    const css = shikiStyleToClass.getCSS();
    if (!css) return;

    tree.children.push({
      type: "element",
      tagName: "style",
      properties: {},
      children: [{ type: "text", value: css }],
    });
  };
}

// MDX turns a table column's alignment into a JSX style prop, which renders as
// style="text-align:right". The CSP sets style-src-attr 'none', so browsers drop
// it and the column renders left-aligned. This moves the value to a data
// attribute that global.css styles, before MDX builds the JSX.
function tableCellAlignment() {
  return tree => {
    const visit = node => {
      if (
        node?.type === "element" &&
        (node.tagName === "td" || node.tagName === "th") &&
        node.properties?.align
      ) {
        node.properties.dataAlign = node.properties.align;
        delete node.properties.align;
      }

      for (const child of node?.children ?? []) visit(child);
    };

    visit(tree);
  };
}

// https://astro.build/config
export default defineConfig({
  site: "https://www.russrimmerman.com",
  markdown: {
    processor: unified({
      rehypePlugins: [
        accessibleCodeBlocks,
        tableCellAlignment,
        shikiPaletteStyles,
      ],
    }),
    shikiConfig: {
      themes: {
        light: "github-light",
        dark: "github-dark",
      },
      wrap: true,
      transformers: [shikiStyleToClass],
    },
  },
  integrations: [
    mdx(),
    sitemap({
      filter: page => page !== "https://www.russrimmerman.com/search/",
    }),
  ],
  vite: {
    plugins: [
      tailwindcss(),
      {
        name: "standalone-chart-dev-route",
        configureServer(server) {
          // Azure serves public directory indexes; Astro dev requires the filename.
          server.middlewares.use((request, _response, next) => {
            const pathname = request.url?.split("?")[0];
            if (
              (request.method === "GET" || request.method === "HEAD") &&
              (pathname === "/copilot-agentic-platform" ||
                pathname === "/copilot-agentic-platform/")
            ) {
              request.url =
                "/copilot-agentic-platform/index.html" +
                request.url.slice(pathname.length);
            }
            next();
          });
        },
      },
    ],
    build: {
      assetsInlineLimit: 0,
    },
  },
});
