// Review decisions, not keyword-derived lifecycle classifications.
export const previewChecked = "2026-12-02";

const doc = (path, modified, verdict, scope, status) => ({
  title: "Official feature documentation",
  url: `https://learn.microsoft.com/en-us/${path}`,
  modified,
  checked: previewChecked,
  verdict,
  scope,
  ...(status ? { status } : {}),
});
const studio = "microsoft-copilot-studio/";
const dynamics = "dynamics365/";
const foundry = "azure/foundry/";

export const previewReviews = {
  "p-microsoft-copilot-in-viva-insights": doc(
    "viva/insights/advanced/analyst/copilot-query",
    "2026-08-18",
    "unresolved",
    "The current query-authoring article documents access and supported query types, but does not state Preview or a GA milestone. The related Copilot Dashboard launch is not this query-authoring feature."
  ),
  "p-recall": doc(
    "windows/client-management/manage-recall",
    "2025-12-10",
    "verified",
    "The managed-device Recall feature is explicitly named Recall (preview). This does not label Windows or all Copilot+ PC features Preview.",
    "preview"
  ),
  "p-project-manager-agent": doc(
    "planner/turn-off-planner-agent",
    "2026-08-18",
    "unresolved",
    "The linked article now covers Planner Agent and Planner Agent chat, not a separately identified Project Manager agent lifecycle. A renamed or related feature is not enough to confirm the old catalog label."
  ),
  "p-agent-store-in-microsoft-copilot": doc(
    "copilot/manage/copilot-agent-store",
    "2026-12-01",
    "unresolved",
    "The current article describes the Plugins page, formerly Agent Store. It does not establish an exact GA milestone for every store capability. A launched agent-submission enhancement is not whole-store lifecycle evidence."
  ),
  "p-salesforce-in-copilot": doc(
    "microsoft-365/copilot/connectors/salesforce-admin-published-federated-connector",
    "2026-11-20",
    "verified",
    "The Salesforce federated connector (Copilotforce) is explicitly in public preview and uses the Salesforce beta MCP server.",
    "preview"
  ),
  "p-other-dynamics-365-sales-agents": doc(
    `${dynamics}sales/ai-agent-overview`,
    "2026-11-20",
    "mixed",
    "This groups Sales Qualification, Opportunity, Research, and other capabilities. Research has a preview-specific FAQ; the umbrella does not have one verified lifecycle. Do not extend that subfeature label to every Sales agent."
  ),
  "p-case-management-agent": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2025-10-21",
    title:
      "Dynamics 365 announcement: service agents reach general availability",
    url: "https://www.microsoft.com/en-us/dynamics-365/blog/business-leader/2025/10/21/from-systems-of-record-to-systems-of-action-dynamics-365-agentic-business-applications-for-the-frontier/",
    scope:
      "The October 21, 2025 announcement lists Case Management Agent among the service agents moving to general availability beginning October 24, 2025, and a November 14, 2025 product team post says it is now generally available after a public preview that began in April 2025. Features inside the agent keep their own lifecycle: autonomous follow-up and closure of cases is a production-ready preview feature, and shadow mode and simulations are preview. They do not make the whole agent Preview.",
    also: [
      {
        title:
          "November 14, 2025: create and update cases with Case Management Agent",
        url: "https://www.microsoft.com/en-us/dynamics-365/blog/it-professional/2025/11/14/effortlessly-create-and-update-cases-with-case-management-agent/",
      },
    ],
  },
  "p-customer-intent-agent": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2025-10-21",
    title:
      "Dynamics 365 announcement: service agents reach general availability",
    url: "https://www.microsoft.com/en-us/dynamics-365/blog/business-leader/2025/10/21/from-systems-of-record-to-systems-of-action-dynamics-365-agentic-business-applications-for-the-frontier/",
    scope:
      "The October 21, 2025 announcement lists Customer Intent Agent among the service agents moving to general availability beginning October 24, 2025, and a Learn release plan overview archived on April 20, 2026 says it is one of four AI agents that reached GA in October 2025. Intent-driven routing, which uses this agent, is a separate production-ready preview feature that supports the case channel only; it does not make the agent itself Preview.",
    also: [
      {
        title:
          "Dynamics 365 Customer Service 2026 release wave 1 overview (archived)",
        url: "https://learn.microsoft.com/en-us/previous-versions/dynamics365/release-plan/2026wave1/service/dynamics365-customer-service/",
      },
    ],
  },
  "p-customer-knowledge-management-agent": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2025-10-21",
    title:
      "Dynamics 365 announcement: service agents reach general availability",
    url: "https://www.microsoft.com/en-us/dynamics-365/blog/business-leader/2025/10/21/from-systems-of-record-to-systems-of-action-dynamics-365-agentic-business-applications-for-the-frontier/",
    scope:
      "The October 21, 2025 announcement lists Customer Knowledge Management Agent among the service agents moving to general availability beginning October 24, 2025, and a Learn release plan overview archived on April 20, 2026 says it is one of four AI agents that reached GA in October 2025. On the classic experience page, custom record types and automatic article updates are production-ready preview features. Learn documents a new setup experience beside the classic one, and neither page marks the agent itself as preview.",
    also: [
      {
        title:
          "Dynamics 365 Customer Service 2026 release wave 1 overview (archived)",
        url: "https://learn.microsoft.com/en-us/previous-versions/dynamics365/release-plan/2026wave1/service/dynamics365-customer-service/",
      },
    ],
  },
  "p-scheduling-operations-agent": doc(
    `${dynamics}field-service/soa-overview`,
    "2026-09-18",
    "verified",
    "Scheduling Operations Agent is explicitly a preview feature. Roadmap 577807 and 576884 remain In development with March 2027 GA targets; a target is not a launch.",
    "preview"
  ),
  "p-field-service-capabilities-in-service-agent": doc(
    `${dynamics}field-service/service-agent-overview`,
    "2026-11-23",
    "verified",
    "Field Service capabilities in Service Agent are explicitly preview. This is not a lifecycle claim for every Customer Service capability in the shared Service Agent.",
    "preview"
  ),
  "p-account-reconciliation-agent": doc(
    `${dynamics}finance/general-ledger/acct-rec-agent`,
    "2026-11-19",
    "verified",
    "The Account Reconciliation Agent article explicitly identifies production-ready preview. Production-ready preview is not GA.",
    "preview"
  ),
  "p-expense-agent-time-and-expense-agent": doc(
    `${dynamics}project-operations/expense/expense-agent-overview`,
    "2026-09-18",
    "mixed",
    "Expense Agent is explicitly production-ready preview. The combined catalog entry also includes Time and Expense Agent approvals; the Expense Agent article alone cannot verify the combined lifecycle."
  ),
  "p-procurement-agent-supplier-communications": doc(
    `${dynamics}supply-chain/procurement/procurement-agent-supplier-com-overview`,
    "2026-09-01",
    "verified",
    "Supplier communications is explicitly production-ready preview. This is limited to this Procurement Agent capability, not all procurement features.",
    "preview"
  ),
  "p-payables-agent": {
    ...doc(
      `previous-versions/${dynamics}release-plan/2025wave2/smb/dynamics365-business-central/use-payables-agent-more-countries-regions`,
      "2026-08-27",
      "verified",
      "The release documentation explicitly says Payables Agent has become generally available and is no longer in preview. January 9, 2026 is the listed country expansion, not an invented original GA date. This archived release history is corroborated by the current Business Central Payables Agent overview; later invoice capabilities keep their own scope.",
      "ga"
    ),
    title: "Payables Agent GA and country expansion",
  },
  "p-customer-insights-journeys-agents-and-copilot": doc(
    `${dynamics}customer-insights/journeys/copilot-overview`,
    "2026-10-13",
    "mixed",
    "This umbrella combines journey creation, query assist, email generation, and conversational journeys. The overview supplies no single lifecycle for that combination; Preview for one agent must not label all Copilot capabilities."
  ),
  "p-microsoft-copilot-tuning-and-frontier-tuning": doc(
    "copilot/manage/copilot-tuning-overview",
    "2026-11-19",
    "mixed",
    "Copilot Tuning is explicitly early access preview. The combined Frontier Tuning name is broader. Roadmap 552589 covers templates only and remains In development despite its June 2026 GA forecast."
  ),
  "p-microsoft-copilot-harness": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-08-03",
    modified: "2026-11-03",
    title: "Microsoft Copilot harness: general availability for production use",
    url: "https://techcommunity.microsoft.com/blog/copilot-studio-blog/more-powerful-agents-and-workflows-for-autonomous-business-processes-introducing/4542969",
    scope:
      "The August 3, 2026 production GA announcement supersedes the June production-ready preview. It used the former GitHub Copilot harness name. Microsoft's October 28 rename announcement confirms this is the Microsoft Copilot harness, with no change to existing agents' capabilities or billing. Natural-language authoring, memory, migration, and browser computer use retain their own preview or planned scope; none makes the whole harness Preview.",
    also: [
      {
        title: "October 28, 2026: harness rename",
        url: "https://www.microsoft.com/en-us/copilot/blog/copilot-studio/the-github-copilot-harness-in-copilot-studio-is-now-the-microsoft-copilot-harness/",
      },
      {
        title: "Current harness overview and feature comparison",
        url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/overview",
      },
    ],
  },
  "p-customer-conversation-harness": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-11-18",
    title:
      "Microsoft Ignite 2026: Customer Conversation harness generally available",
    url: "https://www.microsoft.com/en-us/copilot/blog/copilot-studio/build-and-manage-business-processes-with-microsoft-copilot-studio/",
    scope:
      "The November 18, 2026 Microsoft Ignite post on Copilot Studio says the customer conversation harness is now generally available for customer-facing voice and chat, and Microsoft Contact Center Intelligence reached general availability the same day. The October 2026 release notes announced the harness in preview, which predates this statement, and the current Learn overview and harness comparison pages carry no preview label. This harness is separate from the Microsoft Copilot harness. The Contact Center Intelligence announcement lists per-agent model choice as coming soon, and connecting an agent to a live contact center is done in the Microsoft Contact Center Intelligence portal. Roadmap 575277 covers a narrower capability, Contact Center Admin Center users creating Contact Center Intelligence agents, is still In development, and does not change this status.",
    also: [
      {
        title:
          "November 18, 2026: Microsoft Contact Center Intelligence is generally available",
        url: "https://www.microsoft.com/en-us/dynamics-365/blog/it-professional/2026/11/18/microsoft-contact-center-intelligence-now-generally-available-transform-customer-interactions/",
      },
      {
        title: "Customer Conversation harness overview",
        url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/agents-experience/overview-customer-conversation",
      },
      {
        title: "October 2026 release notes: preview launch",
        url: "https://learn.microsoft.com/en-us/microsoft-copilot-studio/whats-new#october-2026",
      },
    ],
  },
  "p-autonomous-agents-and-agent-accounts": doc(
    `${studio}whats-new#october-2026`,
    "2026-11-12",
    "verified",
    "October release notes explicitly mark both Microsoft Copilot harness agent accounts and autonomous event triggers Preview. This does not relabel autonomous agents on the standard harness.",
    "preview"
  ),
  "p-copilot-studio-mcp-server-for-vs-code-github-copilot-cli": doc(
    `${studio}agents-experience/copilot-studio-mcp`,
    "2026-11-12",
    "unresolved",
    "The current Microsoft-published MCP server article and October release entry document availability without a Preview declaration or an explicit GA milestone. This server is not the separate preview MCP publication channel or a tool added to an agent."
  ),
  "p-custom-engine-agents-for-microsoft-365": {
    ...doc(
      "microsoft-365/copilot/extensibility/whats-new-history#july-2025",
      "2026-11-16",
      "verified",
      "The July 2025 release history explicitly announces custom engine agents GA. The earlier February app-channel preview and later file-upload enhancements are separate milestones.",
      "ga"
    ),
    published: "2025-07",
    title: "Custom engine agents generally available",
  },
  "p-api-plugins-and-mcp-actions-for-declarative-agents": doc(
    "plugins/overview-plugins",
    "2026-11-16",
    "unresolved",
    "The current article documents API plugins and MCP actions but does not declare their combined lifecycle. Work IQ Dev Tools GA is tooling evidence, not proof every action transport or manifest capability is GA."
  ),
  "p-copilot-projects": doc(
    "training/modules/github-copilot-across-environments/5-1-github-copilot-app",
    "2026-06-17",
    "unresolved",
    "The mapped Learn unit is app-wide training, not a Projects release announcement. The app GA announcement does not verify Projects; the Projects documentation must be matched separately."
  ),
  "p-third-party-coding-agents-on-github-agent-hq": doc(
    "visualstudio/ide/copilot-specialized-agents?view=visualstudio",
    "2026-11-16",
    "unresolved",
    "The mapped article describes Visual Studio agents, not the GitHub.com Agent HQ feature in the catalog. This platform mismatch cannot verify the Preview label."
  ),
  "p-github-copilot-modernization": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-03-11",
    modified: "2026-11-20",
    title:
      "GitHub Copilot modernization: current capabilities are generally available",
    url: "https://learn.microsoft.com/en-us/azure/developer/github-copilot-app-modernization/overview",
    scope:
      "The Learn overview lists IDE upgrades for .NET, Java, and C++, IDE migration scenarios for .NET and Java, and the modernization agent CLI for assessment and planning as general availability, and Microsoft announced general availability of the modernization agent on June 2, 2026. Formerly GitHub Copilot app modernization. Two Modernize CLI database workflows, SQL Server migration readiness and Oracle-to-PostgreSQL application migration, are public preview and keep that label.",
    also: [
      {
        title: "June 2, 2026: modernization agent general availability",
        url: "https://techcommunity.microsoft.com/blog/appsonazureblog/closing-the-ai-readiness-gap-with-agentic-modernization/4524011",
      },
      {
        title:
          "Modernization agent overview (database workflows in public preview)",
        url: "https://learn.microsoft.com/en-us/azure/developer/github-copilot-app-modernization/modernization-agent/overview",
      },
    ],
  },
  "p-github-advanced-security-with-copilot-autofix-and-secret-scanning": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2024-08-14",
    modified: "2024-08-14",
    title:
      "Copilot Autofix for CodeQL alerts generally available on GitHub.com",
    url: "https://blog.github.com/changelog/2024-08-14-copilot-autofix-for-codeql-code-scanning-alerts-is-now-generally-available/",
    scope:
      "GitHub.com Copilot Autofix is GA for GitHub Advanced Security customers. The mapped Learn article's public preview is specifically Azure DevOps (Azure Repos), a different platform. Agentic autofix and other later enhancements need separate evidence.",
  },
  "p-microsoft-work-iq-api": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-06-23",
    title: "Work IQ APIs reached general availability on June 16, 2026",
    url: "https://techcommunity.microsoft.com/blog/PlannerBlog/enable-agentic-work-management-with-microsoft-planner-mcp-server/4529339",
    scope:
      "A June 23, 2026 Microsoft Tech Community post states that the Work IQ APIs reached general availability on June 16, 2026, and the Microsoft 365 Roadmap lists the unified REST endpoint (559021) and the remote MCP server (559020) as Launched. The June 2, 2026 announcements only promised that date, so this status rests on the later statements. The Work IQ MCP retrieve tool is public preview, and the Roadmap still lists Retrieve (570673) and Researcher access (559018) as In development; those keep their own lifecycle.",
    also: [
      {
        title:
          "Microsoft 365 Roadmap 559021: Work IQ APIs unified REST endpoint",
        url: "https://www.microsoft.com/microsoft-365/roadmap?id=559021",
      },
      {
        title: "Work IQ MCP overview (retrieve tool in public preview)",
        url: "https://learn.microsoft.com/en-us/microsoft-365/copilot/extensibility/work-iq/mcp/overview",
      },
    ],
  },
  "p-fabric-iq-ontology": doc(
    "fabric/iq/ontology/overview",
    "2026-10-16",
    "verified",
    "The ontology item itself is explicitly Preview; this does not mark the entire Fabric platform Preview.",
    "preview"
  ),
  "p-foundry-agent-service-memory": doc(
    `${foundry}agents/concepts/what-is-memory`,
    "2026-11-30",
    "verified",
    "Both Foundry Agent Service memory and the Memory Store API are explicitly preview. They are distinct from memory on Copilot Studio harnesses.",
    "preview"
  ),
  "p-foundry-tool-catalog-and-toolboxes": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-06",
    modified: "2026-06-30",
    title:
      "Toolboxes in Microsoft Foundry generally available (Azure Updates 563481)",
    url: "https://azure.microsoft.com/en-us/updates?id=563481",
    scope:
      "Azure Updates 563481 explicitly marks Toolboxes Launched with June 2026 GA timing. The current Toolbox overview separately marks Skills Preview; that enhancement must not make all toolboxes Preview. The later September product roundup corroborates GA, not a second launch.",
    also: [
      {
        title: "Toolbox overview: Skills preview",
        url: "https://learn.microsoft.com/en-us/azure/foundry/agents/concepts/toolbox-overview",
      },
    ],
  },
  "p-agent-grid": doc(
    "azure/agent-grid/overview",
    "2026-11-18",
    "verified",
    "Azure Agent Grid is explicitly limited preview for Azure Container Instances sandboxes and Azure Kubernetes Service; access is by request.",
    "preview"
  ),
  "p-agent-sandbox-extension-for-aks": doc(
    "azure/aks/agent-sandbox-cluster-extension",
    "2026-11-23",
    "verified",
    "The Agent Sandbox cluster extension itself is explicitly Preview. The optional Pod snapshot extension is a separate preview.",
    "preview"
  ),
  "p-microsoft-fabric-horizondb": doc(
    "fabric/database/horizondb/overview",
    "2026-11-20",
    "verified",
    "Fabric HorizonDB is explicitly in public preview, not a Preview label for all Fabric databases.",
    "preview"
  ),
  "p-fabric-data-engineering-data-engineering-agent": doc(
    "fabric/data-engineering/data-engineering-agent-overview",
    "2026-10-29",
    "verified",
    "The Data engineering agent (Project Osmos) is explicitly Preview, with separate preview terms and regional limits.",
    "preview"
  ),
  "p-fabric-real-time-intelligence-operations-agents": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-06-02",
    title: "Microsoft Build 2026: operations agents are generally available",
    url: "https://azure.microsoft.com/en-us/blog/microsoft-build-2026-building-agentic-apps-with-microsoft-fabric-and-microsoft-databases/",
    scope:
      "The June 2, 2026 Build blog announces that operations agents are now generally available, and a Learn article on workspace outbound access protection repeats that operations agent is generally available. Add-on capabilities keep their own preview labels: Investigator insights, pre-approved actions, root-cause analysis, the performance view, workspace outbound access protection for operations agents, Operations Agent for Pipelines in Data Factory, and the remote MCP server for operations agents. Trial capacities are not supported.",
    also: [
      {
        title:
          "Outbound access protection for operations agents (feature in preview)",
        url: "https://learn.microsoft.com/en-us/fabric/security/workspace-outbound-access-protection-operations-agent",
      },
    ],
  },
  "p-azure-container-apps-dynamic-sessions-and-sandboxes": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-09-23",
    title: "Azure Container Apps Sandboxes, now generally available",
    url: "https://techcommunity.microsoft.com/blog/appsonazureblog/azure-container-apps-sandboxes-now-generally-available/4559125",
    scope:
      "Both members of the box are generally available: dynamic sessions were announced GA on November 19, 2024 (Python code interpreter and custom sessions), and Azure Container Apps Sandboxes were announced GA on September 23, 2026 and repeated in the November 17, 2026 Ignite post. Some capabilities keep their own preview labels: JavaScript code interpreter sessions, dynamic shell sessions with MCP support, sandbox connectors and triggers, and the Terraform provider for sandboxes.",
    also: [
      {
        title: "November 19, 2024: dynamic sessions general availability",
        url: "https://techcommunity.microsoft.com/blog/appsonazureblog/azure-container-apps-dynamic-sessions-general-availability-and-more/4303561",
      },
      {
        title:
          "November 17, 2026: what's new in Azure Container Apps at Ignite",
        url: "https://techcommunity.microsoft.com/blog/appsonazureblog/whats-new-in-azure-container-apps-at-ignite26/4573042",
      },
    ],
  },
  "p-azure-cosmos-db": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2017-05-10",
    modified: "2017-05-10",
    title: "Azure Cosmos DB general availability",
    url: "https://azure.microsoft.com/en-us/blog/azure-cosmos-db-microsofts-globally-distributed-multi-model-database-service/",
    scope:
      "The Azure Cosmos DB service is GA, explicitly announced May 10, 2017. This does not establish GA for every later vector, AI, or Agent Kit enhancement.",
  },
  "p-windows-agentic-features": doc(
    "windows/ai/mcp/overview",
    "2026-06-04",
    "unresolved",
    "The catalog is broader than the linked Windows MCP overview. The source does not establish a single lifecycle for all Windows agentic features; verify each Windows build and capability."
  ),
  "p-mcp-server-governance": doc(
    "microsoft-agent-365/tooling-servers-overview",
    "2026-11-19",
    "mixed",
    "Agent 365 governance and individual MCP servers have different scope. The article explicitly marks Calendar, Mail, SharePoint, OneDrive, Teams, and other managed servers Preview; that is not proof every governance control is Preview."
  ),
  "p-power-platform-inventory": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-03-19",
    modified: "2026-03-19",
    title: "Power Platform inventory generally available",
    url: "https://www.microsoft.com/en-us/power-platform/blog/power-apps/whats-new-in-power-platform-march-2026-feature-update/",
    scope:
      "The March product update explicitly announces inventory GA. The current inventory documentation separately marks Power Pages inventory and the Power Platform CLI query interface Preview; those scopes do not reverse core inventory GA.",
    also: [
      {
        title: "Current inventory scope and preview interfaces",
        url: "https://learn.microsoft.com/en-us/power-platform/admin/power-platform-inventory",
      },
    ],
  },
  "p-power-platform-security-overview": doc(
    "power-platform/admin/security/security-overview",
    "2026-08-14",
    "mixed",
    "Security score is explicitly Preview. The article covers a broader security administration area, so that score does not establish a Preview lifecycle for every security control."
  ),
  "p-data-security-investigations": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-01-27",
    modified: "2026-01-27",
    title: "Microsoft Purview Data Security Investigations GA confirmation",
    url: "https://techcommunity.microsoft.com/event/microsoft-security-events/ask-microsoft-anything-purview-data-security-investigations-part-2/4485393",
    scope:
      "The product team's January 27 event announcement explicitly states Data Security Investigations is now GA. This is a dated GA confirmation, not a claimed original launch day. DSPM integrations and later examinations have their own milestones.",
  },
  "p-data-security-posture-management-dspm": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2026-05-21",
    modified: "2026-05-21",
    title: "New Microsoft Purview DSPM experience generally available",
    url: "https://www.microsoft.com/en-us/security/blog/2026/05/21/whats-new-in-microsoft-security-may-2026/",
    scope:
      "The May 21, 2026 product announcement confirms the new DSPM experience GA. Roadmap 532728 is Launched for Worldwide (Standard Multi-Tenant), with May 2026 GA timing. The similar-title roadmap 561036 applies to GCC, GCC High, and DoD and remains In development with a January 2027 target. These cloud-specific records are not contradictory. Partner-source setup and later enhancements retain their own lifecycle.",
  },
  "p-insider-risk-management-for-ai-and-agents": doc(
    "purview/insider-risk-management-monitoring-agents",
    "2026-08-04",
    "verified",
    "The catalog's agent-monitoring capability is the explicitly Preview Risky Agents policy, not all Insider Risk Management.",
    "preview"
  ),
  "p-security-copilot-agents-in-purview": doc(
    "purview/copilot-in-purview-agents-overview",
    "2026-03-23",
    "mixed",
    "This combines triage and posture agents. The overview labels posture agents Preview, while roadmap 542790 now marks the DSPM posture agent Launched. That newer exact record supersedes the older preview for that agent only; the other agents require independent lifecycle review."
  ),
  "p-microsoft-purview-protection-policies-for-fabric": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2025-09-16",
    title:
      "Purview Information Protection policies for Fabric items: generally available",
    url: "https://www.microsoft.com/en-us/security/blog/2025/09/16/microsoft-purview-innovations-for-your-fabric-data-unify-data-security-and-governance-for-the-ai-era/",
    scope:
      "The September 16, 2025 Microsoft Security blog says Microsoft Purview Information Protection policies for Fabric items are now generally available, and Learn's Fabric overview of protection policies carries no preview label. The (preview) labels that remain on Learn sit on the shared Purview portal page name and an umbrella article that also cover Azure sources, whose own article is labeled preview. This covers native Fabric items and Power BI semantic models; the overview lists Power BI reports and dashboards as not supported. The announcement uses the name Information Protection policies for Fabric items.",
    also: [
      {
        title: "Protection policies in Microsoft Fabric",
        url: "https://learn.microsoft.com/en-us/fabric/governance/protection-policies-overview",
      },
    ],
  },
  "p-sentinel-for-agentic-security": {
    verdict: "verified",
    status: "ga",
    checked: previewChecked,
    published: "2025-11-18",
    title: "Microsoft Sentinel MCP server and graph: generally available",
    url: "https://techcommunity.microsoft.com/blog/microsoft-security-blog/microsoft-sentinel-mcp-server---generally-available-with-exciting-new-capabiliti/4470125",
    scope:
      "The box names a platform, not a single product, and each named part has a dated GA announcement: the Sentinel data lake on September 30, 2025, and the MCP server and the graph on November 18, 2025 (graph GA starting December 1, 2025). Custom graphs and the graph MCP tool collection keep their own preview labels, and a Learn link label on the Sentinel overview still reads (preview) for the MCP server. These do not make the platform Preview.",
    also: [
      {
        title: "November 18, 2025: Sentinel graph generally available",
        url: "https://techcommunity.microsoft.com/blog/microsoft-security-blog/uncover-hidden-security-risks-with-microsoft-sentinel-graph/4469437",
      },
      {
        title: "September 30, 2025: Sentinel data lake generally available",
        url: "https://techcommunity.microsoft.com/blog/microsoft-security-blog/microsoft-sentinel-data-lake-is-now-generally-available/4456342",
      },
    ],
  },
  "p-global-secure-access-for-ai": doc(
    "entra/global-secure-access/how-to-ai-prompt-injection-protection",
    "2026-09-01",
    "unresolved",
    "The linked prompt-injection protection guidance is narrower than all Global Secure Access for AI and supplies no explicit whole-entry lifecycle. Verify protection mode, traffic scope, and licensing separately."
  ),
  "p-intune-controls-for-local-ai-agents": doc(
    "intune/device-security/security-baselines/ref-openclaw-settings",
    "2026-07-01",
    "unresolved",
    "A settings reference for the OpenClaw local-agent baseline is not a launch record for every Intune local-agent control. No explicit lifecycle for the entire catalog grouping was established."
  ),
  "p-azure-policy-built-in-definitions-for-foundry": doc(
    "azure/ai-services/policy-reference",
    "2026-11-24",
    "mixed",
    "The definition catalog contains individually versioned preview and non-preview policies. Egress-policy definitions marked Preview do not establish that all built-in Foundry policies are Preview."
  ),
  "p-confidential-computing-for-ai": doc(
    "azure/confidential-computing/confidential-ai",
    "2026-10-28",
    "mixed",
    "The Confidential AI overview calls specific confidential GPU virtual machines limited preview. The umbrella includes other hardware and partner solutions; one VM family must not determine all Confidential AI lifecycle labels."
  ),
  "p-foundry-guardrails-and-controls": doc(
    `${foundry}guardrails/guardrails-overview`,
    "2026-11-30",
    "mixed",
    "Agent content-safety guardrails are Preview. Network egress controls for hosted agents are GA except Transform rules, which remain Preview. Prompt agents with a harness are separately Preview. These scopes do not share one lifecycle."
  ),
  "p-azure-ai-content-safety": doc(
    "azure/ai-services/content-safety/overview",
    "2026-11-30",
    "mixed",
    "The retirement notice explicitly lists Analyze Multimodal, custom categories (rapid), and other public-preview capabilities retiring April 30, 2027. Groundedness detection is separately labeled Preview in the feature table, but is not in that retirement list; the page's old caveat incorrectly included it."
  ),
  "p-microsoft-copilot-code": doc(
    "copilot/code/overview",
    "2026-11-17",
    "mixed",
    "The article explicitly identifies Copilot Code as a Frontier preview. The catalog already uses Frontier. The phrase live preview in the summary describes rendered output, not a separate release status."
  ),
  "p-workforce-insights-agent": doc(
    "copilot/manage/overview-wfi-agent",
    "2026-11-18",
    "unresolved",
    "Preview changes describes reviewing proposed configuration changes, not release maturity. This is a Frontier agent, but this wording does not independently confirm its lifecycle."
  ),
  "p-sales-development-agent": doc(
    `${dynamics}sales/sales-dev-agent/sales-development-agent-overview`,
    "2026-11-13",
    "mixed",
    "The source explicitly identifies a preview available through the Microsoft 365 Frontier program. The catalog's Frontier label and the documentation title's Preview describe the same early-access scope, not conflicting GA evidence."
  ),
  "p-runtime-protection-for-local-ai-agents": doc(
    "defender-endpoint/ai-agent-runtime-protection-overview",
    "2026-11-20",
    "verified",
    "The Microsoft Defender for Endpoint article explicitly names AI Agent Runtime Protection Preview, including documented audit/block-mode caveats. This feature-specific evidence supersedes the catalog's GA badge; it does not label Defender for Endpoint itself Preview.",
    "preview"
  ),
};

export const featureRoadmapLinks = {
  "p-microsoft-copilot-harness": ["576272"],
  "p-customer-conversation-harness": ["575277"],
  "p-scheduling-operations-agent": ["577807", "576884"],
  "p-customer-intent-agent": ["577819"],
  "p-case-management-agent": ["576775"],
  "p-microsoft-copilot-tuning-and-frontier-tuning": ["552589"],
  "p-microsoft-work-iq-api": ["559020", "559021", "570673", "559018"],
  "p-data-security-posture-management-dspm": ["532728", "561036"],
  "p-security-copilot-agents-in-purview": ["542790"],
};
for (const [product, ids] of Object.entries(featureRoadmapLinks)) {
  previewReviews[product].also = [
    ...(previewReviews[product].also || []),
    ...ids.map(id => ({
      title: `Official roadmap ${id} (feature-specific scope)`,
      url: `https://www.microsoft.com/microsoft-365/roadmap?id=${id}`,
    })),
  ];
}

export const enrichmentCorrections = {
  "p-microsoft-copilot-harness": {
    summary:
      "A generally available authoring and runtime environment for reasoning-heavy, multistep agents. Makers configure instructions, knowledge, tools, skills, a model, and connected agents on one Build tab. Natural-language agent authoring remains a preview capability.",
    highlights: [
      "Creates, edits, and reasons over Word, Excel, PowerPoint, and PDF files natively.",
      "Supports skills and per-user memory (preview), and runs each task in a secure sandbox.",
      "Agents and workflows on this harness consume Copilot Credits through usage-based billing.",
    ],
    note: "The harness reached general availability on August 3, 2026 under its former GitHub Copilot harness name. Natural-language authoring, memory, and upgrades from the standard harness remain feature-specific previews. Browser computer use is separately tracked by Roadmap 576272 as In development.",
    alm: 'Supported; evolving. Solutions / Application Lifecycle Management ("ALM") support is listed as supported in the current harness comparison. The preview upgrade operation is a separate capability, not a Preview label for ALM or the harness.',
  },
  "p-azure-ai-content-safety": {
    note: "Analyze Multimodal, custom categories (rapid), and other listed public-preview capabilities retire April 30, 2027. Groundedness detection is separately labeled Preview; it is not included in that retirement list.",
  },
  "p-foundry-tool-catalog-and-toolboxes": {
    note: "Toolboxes are generally available (Azure Updates 563481, June 2026). Skills within Toolbox remain Preview; availability of one enhancement does not change the whole toolbox lifecycle.",
  },
  "p-power-platform-inventory": {
    note: "Core inventory is generally available. Power Pages inventory and the Power Platform CLI query interface retain feature-specific Preview designations in the current documentation.",
  },
};
