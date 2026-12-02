import { enrichmentCorrections, previewReviews } from "./preview-audit.js";

export const releasesChecked = "2026-12-02";

export const releaseSources = {
  github: {
    title: "GitHub Changelog",
    url: "https://blog.github.com/changelog/",
    scope:
      "GitHub-wide announcements; match the app, CLI, IDE, or feature explicitly.",
  },
  m365: {
    title: "Microsoft 365 Copilot release notes",
    url: "https://learn.microsoft.com/en-us/microsoft-365/copilot/release-notes",
    scope:
      "Released features by platform, with gradual tenant deployment; not every catalog label has an exact match.",
  },
  studio: {
    title: "What's new in Copilot Studio",
    url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new",
    scope:
      "Monthly feature releases. Harness-specific previews do not change the status of the whole product.",
  },
  foundry: {
    title: "What's new in Microsoft Foundry",
    url: "https://learn.microsoft.com/en-us/azure/foundry/whats-new-foundry",
    scope:
      "Documentation and product updates; the retrieved page highlights August 2026, not an exhaustive current launch ledger.",
  },
  fabric: {
    title: "What's new in Microsoft Fabric",
    url: "https://learn.microsoft.com/en-us/fabric/fundamentals/whats-new",
    scope:
      "Feature-level preview and GA updates. A preview enhancement does not make the entire Fabric product a preview.",
  },
  power: {
    title: "Power Platform and Dynamics 365 released versions",
    url: "https://learn.microsoft.com/en-us/power-platform/released-versions/",
    scope:
      "Release-note directory, not lifecycle proof for every business agent or governance capability.",
  },
  apps: {
    title: "Power Apps released versions",
    url: "https://learn.microsoft.com/en-us/power-platform/released-versions/powerapps",
    scope:
      "Version availability varies by region and component; preview-region builds are not whole-product preview status.",
  },
  automate: {
    title: "Power Automate released versions",
    url: "https://learn.microsoft.com/en-us/power-platform/released-versions/power-automate",
    scope:
      "Retrieved history ends in August 2025; useful as an official release-note link, not current lifecycle confirmation.",
  },
  security: {
    title: "What's new in Microsoft Security Copilot",
    url: "https://learn.microsoft.com/en-us/copilot/security/whats-new-copilot-security",
    scope:
      "Retrieved page ends in April 2026. Individual agents have separate preview and GA milestones.",
  },
  sre: {
    title: "What's new in Azure SRE Agent in the GA release",
    url: "https://techcommunity.microsoft.com/blog/appsonazureblog/whats-new-in-azure-sre-agent-in-the-ga-release/4500779",
    scope:
      "March 10, 2026 GA release highlights, not a continuously updated changelog.",
  },
};

// Exact family IDs only: a nearby product name is not evidence of coverage.
export const familyReleaseSources = {
  "f-github-copilot": ["github"],
  "f-microsoft-copilot-app-and-core-experiences": ["m365"],
  "f-copilot-in-the-microsoft-365-apps": ["m365"],
  "f-microsoft-prebuilt-agents": ["m365"],
  "f-extend-microsoft-365-copilot": ["m365"],
  "f-microsoft-copilot-studio": ["studio"],
  "f-power-platform-and-copilot-studio-governance": ["studio", "power"],
  "f-power-platform-and-copilot-studio-data-controls": ["studio", "power"],
  "f-microsoft-foundry": ["foundry"],
  "f-microsoft-fabric": ["fabric"],
  "f-microsoft-fabric-and-onelake-governance": ["fabric"],
  "f-dynamics-365-and-business-agents": ["power"],
  "f-power-platform": ["power"],
};

export const productReleaseSources = {
  "p-azure-sre-agent": ["sre"],
  "p-power-apps": ["apps"],
  "p-power-automate": ["automate"],
  "p-microsoft-security-copilot-and-its-agents": ["security"],
};

const appGA =
  "https://blog.github.com/changelog/2026-06-17-github-copilot-app-generally-available/";
const studioNotes = releaseSources.studio.url;

const priorReleaseReviews = {
  "p-azure-sre-agent": {
    verdict: "verified",
    status: "ga",
    published: "2026-03-10",
    title: "Announcing general availability for the Azure SRE Agent",
    url: "https://techcommunity.microsoft.com/blog/appsonazureblog/announcing-general-availability-for-the-azure-sre-agent/4500682",
    scope:
      "The Azure SRE Agent service, not just an integration. The announcement was updated April 10, 2026. Azure Updates record 558321 independently reports Launched with a March 2026 GA month; newer integration previews do not reverse service GA.",
  },
  "p-github-copilot-app-desktop": {
    verdict: "verified",
    status: "ga",
    published: "2026-06-17",
    title: "GitHub Copilot app generally available",
    url: appGA,
    scope:
      "The desktop app on macOS, Windows, and Linux. Preview features below retain their own lifecycle; they do not make the whole app a preview.",
    changes: [
      {
        published: "2026-11-18",
        title: "Eight more connectors (public preview)",
        url: "https://blog.github.com/changelog/2026-11-18-connect-supabase-box-calendly-and-more-to-copilot/",
        summary:
          "Box, Buildkite, Calendly, ClickUp, Mixpanel, Supabase, Webflow, and Wix join the connector catalog. Business and Enterprise access requires admin preview policy and applicable allowlist approval.",
      },
      {
        published: "2026-11-18",
        title: "Team plugin defaults (GA)",
        url: "https://blog.github.com/changelog/2026-11-18-customize-github-copilot-for-your-team/",
        summary:
          "Business and Enterprise teams can share default plugins with direct members in the app, VS Code, and CLI. Enterprise and organization policies still take precedence.",
      },
      {
        published: "2026-11-17",
        title: "Copilot app: Microsoft Ignite releases",
        url: "https://blog.github.com/changelog/2026-11-17-github-copilot-app-microsoft-ignite-releases/",
        summary:
          "Azure DevOps repositories and browser use are public previews. GitHub Enterprise Server support is GA in app 1.2.0 and later (first announced November 13). Cloud sessions are unavailable for Azure DevOps and GitHub Enterprise Server repositories.",
      },
    ],
  },
  "p-github-copilot-cli": {
    verdict: "verified",
    status: "ga",
    published: "2026-02-25",
    title: "GitHub Copilot CLI is now generally available",
    url: "https://blog.github.com/changelog/2026-02-25-github-copilot-cli-is-now-generally-available/",
    scope:
      "The terminal-native Copilot CLI, not an IDE extension or the desktop app. Admin policy is required for Business and Enterprise. Later browser-use and Entra sign-in previews are separate features.",
  },
  "p-quality-evaluation-agent": {
    verdict: "verified",
    status: "ga",
    published: "2026-02-05",
    title: "Quality Evaluation Agent: conversation capabilities GA",
    url: "https://www.microsoft.com/en-us/dynamics-365/blog/it-professional/2026/02/05/quality-evaluation-agent-conversation-ga/",
    scope:
      "Case capabilities became generally available on October 24, 2025, and conversation capabilities on February 6, 2026, joining case evaluation as a GA feature. Evaluation of emails and coaching and development are labeled preview on Learn. Newer posts describe quality evaluation as a skill of a Quality Management agent, so the surrounding suite also appears under other names.",
    also: [
      {
        title:
          "October 30, 2025: Quality Evaluation Agent case capabilities generally available",
        url: "https://www.microsoft.com/en-us/dynamics-365/blog/it-professional/2025/10/30/elevate-support-excellence-with-quality-evaluation-agent/",
      },
    ],
  },
  "p-financial-reconciliation-agent": {
    verdict: "verified",
    status: "ga",
    published: "2025-10-15",
    title:
      "Finance Agent release notes: Financial Reconciliation is generally available",
    url: "https://learn.microsoft.com/en-us/copilot/finance/whats-new/whats-new-october-2025",
    scope:
      "The October 2025 Finance Agent release notes say the Financial Reconciliation feature is now generally available, the Microsoft Dynamics 365 blog of October 20, 2025 lists it as Generally Available, and a May 27, 2026 Microsoft Copilot blog post still describes the Finance Agent solution as generally available. One Learn overview article, Reconciliation in Excel, still carries a prerelease banner. Variance Analysis is labeled preview in the May 2026 release notes, and Finance Agent in Copilot chat is labeled Frontier. Formerly the Data Reconciliation feature of Microsoft Copilot for Finance, and separate from the Account Reconciliation Agent in Dynamics 365 Finance.",
    also: [
      {
        title: "October 20, 2025: Finance in Microsoft 365 Copilot",
        url: "https://www.microsoft.com/en-us/dynamics-365/blog/it-professional/2025/10/20/empowering-finance-with-an-ai-assistant-in-microsoft-365-copilot/",
      },
    ],
  },
  "p-sales-order-agent": {
    verdict: "verified",
    status: "ga",
    published: "2026-11-18",
    title:
      "Business Central Update 27.1: Sales Order Agent listed as generally available",
    url: "https://learn.microsoft.com/en-us/dynamics365/business-central/dev-itpro/whatsnew/whatsnew-update-27-1",
    scope:
      "The Business Central Update 27.1 what's new page lists the Sales Order Agent under General availability, and the setup article updated November 16, 2026 says the agent is listed under Generally available. Business Central only. The Item availability in Sales Order Agent capability is labeled preview in the overview article.",
    also: [
      {
        title: "Set up Sales Order Agent",
        url: "https://learn.microsoft.com/en-us/dynamics365/business-central/sales-order-agent-setup",
      },
    ],
  },
  "p-copilot-spaces": {
    verdict: "verified",
    status: "ga",
    published: "2025-09-24",
    title: "Copilot Spaces is now generally available",
    url: "https://blog.github.com/changelog/2025-09-24-copilot-spaces-is-now-generally-available/",
    scope:
      "Generally available on github.com for all Copilot users since September 24, 2025, including access to spaces in IDEs through the remote GitHub MCP server. The Copilot Spaces API has its own general availability announcement dated May 18, 2026. GitHub Docs carries no preview label for Spaces.",
    also: [
      {
        title: "May 18, 2026: Copilot Spaces API generally available",
        url: "https://blog.github.com/changelog/2026-05-18-copilot-spaces-api-now-generally-available/",
      },
    ],
  },
  "p-foundry-local-on-azure-local": {
    verdict: "verified",
    status: "ga",
    published: "2026-11-17",
    title:
      "Microsoft Ignite 2026: Foundry Local is generally available on Azure Local",
    url: "https://techcommunity.microsoft.com/blog/azurearcblog/whats-new-with-sovereign-private-cloud-at-microsoft-ignite-2026/4573886",
    scope:
      "Microsoft announced at Ignite on November 17, 2026 that Foundry Local is now generally available on Azure Local, and the Azure blog repeated it on December 2, 2026. Documented on Learn as Foundry Local for Microsoft Sovereign Private Clouds; not the desktop Foundry Local SDK. Content safety guardrails, ARM64 hardware support, model deployment from the Microsoft Foundry portal (connected clusters only), and Agent Service are still preview, and Learn pages updated November 10 and 17, 2026 label the portal deployment path preview. Recheck when those pages are refreshed.",
    also: [
      {
        title: "December 2, 2026: Azure blog on Foundry Local on Azure Local",
        url: "https://azure.microsoft.com/en-us/blog/from-sovereign-datacenters-to-the-factory-floor-azure-on-your-terms-at-microsoft-ignite-2026/",
      },
      {
        title:
          "Requirements for Foundry Local on Azure Local (ARM64 support in preview)",
        url: "https://learn.microsoft.com/en-us/azure/azure-sovereign-clouds/private/foundry-local/concept-requirements",
      },
    ],
  },
  "p-computer-use": {
    verdict: "verified",
    status: "ga",
    published: "2026-05",
    title: "Copilot Studio: May 2026 computer use GA",
    url: `${studioNotes}#may-2026`,
    scope:
      "Computer use for agents and agent flows on the standard harness. Standalone tools and computer use on the Microsoft Copilot harness have separate preview or roadmap timing.",
  },
  "p-customer-conversation-harness": {
    verdict: "verified",
    status: "preview",
    published: "2026-10",
    title: "Copilot Studio: October 2026 Customer Conversation harness preview",
    url: `${studioNotes}#october-2026`,
    scope:
      "The Customer Conversation harness. Live contact-center connection has separate portal prerequisites.",
  },
  "p-autonomous-agents-and-agent-accounts": {
    verdict: "verified",
    status: "preview",
    published: "2026-10",
    title: "Copilot Studio: October 2026 agent accounts and triggers",
    url: `${studioNotes}#october-2026`,
    scope:
      "Agent accounts and autonomous event triggers on the Microsoft Copilot harness are both listed as preview. This is not a claim about every autonomous agent on other harnesses.",
  },
  "p-mcp-connectors-and-plugins-in-github-copilot": {
    verdict: "mixed",
    published: "2026-11-18",
    title: "Connectors preview and team plugin defaults GA",
    url: "https://blog.github.com/changelog/2026-11-18-connect-supabase-box-calendly-and-more-to-copilot/",
    scope:
      "This combined catalog label has no single verified lifecycle. Connectors are public preview; team plugin defaults are GA in the separate November 18 announcement. The existing Available label is retained, not certified as GA.",
  },
  "p-microsoft-security-copilot-and-its-agents": {
    verdict: "mixed",
    published: "2026-04",
    title: "Security Copilot: agent-specific release notes",
    url: `${releaseSources.security.url}#april-2026`,
    scope:
      "The combined label includes agents with separate release states: the retrieved release notes list Security Analyst Agent in public preview. The catalog GA label must not be read as GA for every agent; current whole-entry lifecycle remains unverified.",
  },
};

export const releaseReviews = {
  ...Object.fromEntries(
    Object.entries(priorReleaseReviews).map(([id, review]) => [
      id,
      // A newer inventory date must not reverify inherited decisions.
      { checked: "2026-12-02", ...review },
    ])
  ),
  ...previewReviews,
};

const officialHosts = new Set([
  "learn.microsoft.com",
  "docs.github.com",
  "blog.github.com",
  "github.blog",
  "techcommunity.microsoft.com",
  "www.microsoft.com",
  "azure.microsoft.com",
]);

export function safeReleaseUrl(value) {
  try {
    const url = new URL(value);
    return (
      url.protocol === "https:" &&
      officialHosts.has(url.hostname) &&
      !url.username &&
      !url.password &&
      !url.port
    );
  } catch {
    return false;
  }
}

export function sourcesForProduct(productId, familyId) {
  return [
    ...new Set([
      ...(productReleaseSources[productId] || []),
      ...(familyReleaseSources[familyId] || []),
    ]),
  ].map(id => releaseSources[id]);
}

export function applyReleaseReviews(catalog, enrichment) {
  for (const layer of catalog.layers) {
    for (const family of layer.families) {
      for (const product of family.products) {
        const review = releaseReviews[product.id];
        if (review?.verdict === "verified") product.status = review.status;
        else if (review && product.status === "preview")
          product.status = "nostatus";
      }
    }
  }
  if (enrichment) {
    for (const [id, correction] of Object.entries(enrichmentCorrections)) {
      if (!enrichment[id])
        throw new Error(`Unknown enrichment correction: ${id}`);
      Object.assign(enrichment[id], correction);
    }
  }
}

export function formatReleaseDate(value) {
  if (!/^\d{4}-\d{2}(?:-\d{2})?$/.test(value)) {
    throw new Error(`Invalid release date: ${value}`);
  }
  const day = value.length === 10;
  const date = new Date(`${value}${day ? "" : "-01"}T00:00:00Z`);
  if (
    Number.isNaN(date.getTime()) ||
    date.toISOString().slice(0, value.length) !== value
  ) {
    throw new Error(`Invalid release date: ${value}`);
  }
  return new Intl.DateTimeFormat("en-US", {
    year: "numeric",
    month: "long",
    ...(day ? { day: "numeric" } : {}),
    timeZone: "UTC",
  }).format(date);
}
