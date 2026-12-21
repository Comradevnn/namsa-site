// Every placeholder from PLACEHOLDERS.md lives here, one per line, marked with its id.
const slug = process.env.GITHUB_REPOSITORY ?? "OWNER/namsa-site";
const [owner = "OWNER", repo = "namsa-site"] = slug.split("/");

const siteUrl = (process.env.SITE_URL ?? `https://${owner.toLowerCase()}.github.io/${repo}/`).replace(/\/*$/, "/"); // PLACEHOLDER: site-url
const basePath = process.env.BASE_PATH ?? `/${repo}/`; // PLACEHOLDER: site-url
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
  assist: { provider: process.env.ASSIST_PROVIDER ?? "none" }, // PLACEHOLDER: assist
  crawlBlocked: "listed-in-pr", // PLACEHOLDER: crawl-blocked
  analytics: null as string | null, // PLACEHOLDER: analytics
  locale: "en",
  translations: ["en"], // PLACEHOLDER: translations
  essays: "generic", // PLACEHOLDER: essays
};

export const botUserAgent = `NAMSA-ResourceHub-Bot/1.0 (+${siteUrl}resources/about/#bot)`;
