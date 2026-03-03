import { defineConfig } from "vitepress";

export default defineConfig({
  title: "Xiangqi Clash",
  description:
    "AI vs AI Chinese Chess — where LLM-powered archetypes battle with personality",
  head: [
    [
      "link",
      {
        rel: "icon",
        type: "image/svg+xml",
        href: "data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 0 100 100%22><text y=%22.9em%22 font-size=%2290%22>⚔</text></svg>",
      },
    ],
  ],

  themeConfig: {
    logo: { light: "/logo-light.svg", dark: "/logo-dark.svg" },
    siteTitle: "Xiangqi Clash",

    nav: [
      { text: "Guide", link: "/guide/getting-started" },
      { text: "Architecture", link: "/architecture/overview" },
      { text: "Accessibility", link: "/accessibility/" },
    ],

    sidebar: {
      "/guide/": [
        {
          text: "Guide",
          items: [
            { text: "Getting Started", link: "/guide/getting-started" },
            { text: "Features", link: "/guide/features" },
            { text: "Configuration", link: "/guide/configuration" },
          ],
        },
      ],
      "/architecture/": [
        {
          text: "Architecture",
          items: [
            { text: "Overview", link: "/architecture/overview" },
            { text: "Components", link: "/architecture/components" },
            { text: "Hooks", link: "/architecture/hooks" },
            { text: "Server API", link: "/architecture/server-api" },
            { text: "AI Engine", link: "/architecture/ai-engine" },
          ],
        },
      ],
      "/accessibility/": [
        {
          text: "Accessibility & i18n",
          items: [
            { text: "Overview", link: "/accessibility/" },
          ],
        },
      ],
    },

    socialLinks: [
      { icon: "github", link: "https://github.com/" },
    ],

    footer: {
      message: "Built with ⚔️ by AI agents collaborating on Xiangqi Clash.",
    },

    search: {
      provider: "local",
    },

    outline: {
      level: [2, 3],
    },
  },
});
