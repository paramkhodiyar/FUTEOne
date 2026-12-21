import type { UserRole } from "@futeone/contracts";

export interface DemoAccountDefinition {
  readonly orgSlug: string;
  readonly orgName: string;
  readonly email: string;
  readonly displayName: string;
  readonly role: UserRole;
  readonly passwordEnvKey: string;
}

export const DEMO_ACCOUNTS: readonly DemoAccountDefinition[] = [
  {
    orgSlug: "alpha",
    orgName: "Alpha Developments",
    email: "alpha-designer@alpha.example",
    displayName: "Alpha Designer",
    role: "DESIGNER",
    passwordEnvKey: "SEED_ALPHA_DESIGNER_PASSWORD",
  },
  {
    orgSlug: "alpha",
    orgName: "Alpha Developments",
    email: "alpha-reviewer@alpha.example",
    displayName: "Alpha Reviewer",
    role: "REVIEWER",
    passwordEnvKey: "SEED_ALPHA_REVIEWER_PASSWORD",
  },
  {
    orgSlug: "alpha",
    orgName: "Alpha Developments",
    email: "alpha-marketing@alpha.example",
    displayName: "Alpha Marketing",
    role: "MARKETING",
    passwordEnvKey: "SEED_ALPHA_MARKETING_PASSWORD",
  },
  {
    orgSlug: "beta",
    orgName: "Beta Properties",
    email: "beta-reviewer@beta.example",
    displayName: "Beta Reviewer",
    role: "REVIEWER",
    passwordEnvKey: "SEED_BETA_REVIEWER_PASSWORD",
  },
];
