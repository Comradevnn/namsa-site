// Every placeholder from PLACEHOLDERS.md lives here, one per line, marked with its id.
// On Vercel the site owns its whole domain; VERCEL_* values come from the build (the production domain, the linked repo).
const env = process.env;
const vercelRepo =
  env.VERCEL_GIT_REPO_OWNER && `${env.VERCEL_GIT_REPO_OWNER}/${env.VERCEL_GIT_REPO_SLUG}`;
const slug = env.GITHUB_REPOSITORY ?? (vercelRepo || "OWNER/namsa-site");
const [owner = "OWNER", repo = "namsa-site"] = slug.split("/");

const host = env.VERCEL_PROJECT_PRODUCTION_URL || `${owner.toLowerCase()}.github.io/${repo}`;
const siteUrl = (env.SITE_URL || `https://${host}/`).replace(/\/*$/, "/"); // PLACEHOLDER: site-url
const basePath = env.BASE_PATH || (env.VERCEL ? "/" : `/${repo}/`); // PLACEHOLDER: site-url
const contactEmail = "namsaofficial@gmail.com"; // PLACEHOLDER: contact-email
const mainSiteUrl = "https://www.mynamsa.org"; // PLACEHOLDER: main-site-nav

export const hubName = "NAMSA Resource Hub";

export const site = {
  hubName,
  owner, // PLACEHOLDER: github-owner
  repo,
  slug,
  siteUrl,
  basePath,
  customDomain: null as string | null, // PLACEHOLDER: custom-domain
  publish: false, // PLACEHOLDER: publish
  rootHome: "stub", // PLACEHOLDER: root-home
  mainSiteUrl,
  mainSiteNav: [
    // PLACEHOLDER: main-site-nav
    { label: "About", href: mainSiteUrl },
    { label: "Team", href: mainSiteUrl },
    { label: "Events", href: mainSiteUrl },
    { label: "Newsletter", href: mainSiteUrl },
  ],
  wixLink: null as string | null, // PLACEHOLDER: wix-link
  contactEmail,
  welfareContactEmail: "namsaofficial@gmail.com", // PLACEHOLDER: welfare-contact
  pillarContactDefault: "To be announced", // PLACEHOLDER: pillar-contacts
  educationMalaysia: {
    // PLACEHOLDER: education-malaysia-contacts
    email: "em.washingtondc@mohe.gov.my",
    hotline: "+1 202 375 4396",
  },
  reviewers: [] as string[], // PLACEHOLDER: reviewers
  prPermission: "set-at-publish", // PLACEHOLDER: pr-permission
  alerts: { provider: "none" }, // PLACEHOLDER: email-alerts
  reportProblem: {
    // PLACEHOLDER: report-problem
    issueFormUrl: `https://github.com/${slug}/issues/new?template=report-problem.yml`,
    email: contactEmail,
  },
  cms: null as string | null, // PLACEHOLDER: cms
  assist: { provider: env.ASSIST_PROVIDER ?? "none", model: env.ASSIST_MODEL ?? "qwen3:8b" }, // PLACEHOLDER: assist
  crawlBlocked: "listed-in-pr", // PLACEHOLDER: crawl-blocked
  analytics: null as string | null, // PLACEHOLDER: analytics
  locale: "en",
  translations: ["en"], // PLACEHOLDER: translations
  essays: "generic", // PLACEHOLDER: essays
};

// In GitHub Actions the site's own address is known only once the repository variable SITE_URL is set; until
// then the bot points to the repository, which exists.
const botPage = env.GITHUB_ACTIONS && !env.SITE_URL ? `https://github.com/${slug}` : `${siteUrl}resources/about/#bot`;
export const botUserAgent = `NAMSA-ResourceHub-Bot/1.0 (+${botPage})`;
