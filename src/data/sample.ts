import type { Item, Reference, Snapshot } from "../lib/types.ts";

/**
 * Fictional bank content for demos. No real company, product or legal text.
 * Row: codename | name | type | collection | languages | last modified | page? | uses (field > codenames)
 */
const rows = `
investment_risk_disclaimer | Investment risk disclaimer | legal_notice | shared | en,de,fr | 2024-03-11 | |
deposit_protection_notice | Deposit protection notice | legal_notice | shared | en,de,fr | 2025-06-02 | |
lending_terms_notice | Lending terms notice | legal_notice | shared | en,de | 2025-01-20 | |
cookie_notice_2021 | Cookie notice 2021 | legal_notice | shared | en,de | 2021-05-18 | |
branch_closure_notice | Branch closure notice, spring 2023 | legal_notice | retail | en | 2023-02-27 | |
open_account_cta | Open an account | call_to_action | shared | en,de,fr | 2026-02-14 | |
book_advisor_cta | Book an advisor | call_to_action | shared | en,de,fr | 2026-04-08 | | Notice > investment_risk_disclaimer
summer_bonus_cta | Summer bonus 2022 | call_to_action | retail | en | 2022-06-30 | |
refer_friend_cta | Refer a friend | call_to_action | retail | en | 2023-09-12 | |
elena_marsh | Elena Marsh | author | shared | en,de | 2025-10-03 | |
tomas_reyer | Tomas Reyer | author | shared | en | 2025-11-19 | |
former_columnist | Guest columnist | author | shared | en | 2022-01-25 | |
global_equity_fund | Global equity fund | product | wealth | en,de,fr | 2026-09-15 | yes | Legal notice > investment_risk_disclaimer; Call to action > book_advisor_cta
green_bond_fund | Green bond fund | product | wealth | en,de | 2026-08-04 | yes | Legal notice > investment_risk_disclaimer; Call to action > book_advisor_cta
retirement_portfolio | Retirement portfolio | product | wealth | en,fr | 2026-07-21 | yes | Legal notice > investment_risk_disclaimer
business_treasury_plan | Business treasury plan | product | business | en,de | 2026-05-29 | yes | Legal notice > investment_risk_disclaimer, deposit_protection_notice
everyday_account | Everyday account | product | retail | en,de,fr | 2026-10-12 | yes | Legal notice > deposit_protection_notice; Call to action > open_account_cta
youth_saver | Youth saver | product | retail | en | 2026-06-18 | yes | Legal notice > deposit_protection_notice; Call to action > open_account_cta
home_loan | Home loan | product | retail | en,de | 2026-03-30 | yes | Legal notice > lending_terms_notice
equipment_finance | Equipment finance | product | business | en | 2026-01-16 | yes | Legal notice > lending_terms_notice
fund_comparison | Fund comparison table | comparison | wealth | en,de | 2026-09-16 | | Products > global_equity_fund, green_bond_fund, retirement_portfolio; Footnote > investment_risk_disclaimer
account_comparison | Account comparison table | comparison | retail | en | 2026-10-12 | | Products > everyday_account, youth_saver
loan_comparison_2022 | Loan comparison 2022 | comparison | retail | en | 2022-11-08 | | Products > home_loan
market_outlook | Market outlook: what to watch | article | wealth | en,de | 2026-11-24 | yes | Author > elena_marsh; Body > global_equity_fund, investment_risk_disclaimer
start_investing | How to start investing | article | retail | en,fr | 2026-08-27 | yes | Author > tomas_reyer; Body > fund_comparison; Call to action > book_advisor_cta
green_investing | Green investing explained | article | wealth | en | 2026-08-05 | yes | Author > elena_marsh; Body > green_bond_fund
saving_for_children | Saving for your children | article | retail | en | 2026-06-19 | yes | Author > tomas_reyer; Body > youth_saver; Related articles > start_investing
first_home_guide | First home guide | article | retail | en,de | 2026-04-02 | yes | Author > tomas_reyer; Body > home_loan
cash_flow_guide | Cash flow for small firms | article | business | en | 2026-05-30 | yes | Author > elena_marsh; Body > business_treasury_plan
wealth_landing | Wealth management | landing_page | wealth | en,de,fr | 2026-11-25 | yes | Featured products > global_equity_fund, green_bond_fund, retirement_portfolio; Articles > market_outlook, green_investing
retail_landing | Personal banking | landing_page | retail | en,de,fr | 2026-11-02 | yes | Featured products > everyday_account, youth_saver, home_loan; Body > account_comparison; Articles > start_investing, saving_for_children, first_home_guide
business_landing | Business banking | landing_page | business | en,de | 2026-10-20 | yes | Featured products > business_treasury_plan, equipment_finance; Articles > cash_flow_guide
home | Home | landing_page | shared | en,de,fr | 2026-12-01 | yes | Sections > wealth_landing, retail_landing, business_landing; Hero > open_account_cta
investing_faq | Investing questions | faq | wealth | en,de | 2026-07-22 | | Notice > investment_risk_disclaimer
advisor_help_page | Talk to an advisor | landing_page | wealth | en | 2026-07-23 | yes | FAQ > investing_faq; Call to action > book_advisor_cta
holiday_hours_2022 | Holiday opening hours 2022 | faq | retail | en,de | 2022-12-09 | |
app_launch_banner | Mobile app launch banner | banner | retail | en | 2022-04-14 | | Call to action > open_account_cta
rate_change_banner | Rate change banner, June 2024 | banner | retail | en | 2024-06-03 | |
partner_logo_strip | Partner logo strip | banner | business | en | 2023-05-22 | |
newsletter_signup_old | Newsletter sign-up (old) | form | shared | en | 2022-08-17 | |
contact_form | Contact form | form | shared | en,de,fr | 2025-09-09 | |
contact_us | Contact us | landing_page | shared | en,de,fr | 2025-09-10 | yes | Form > contact_form
`;

type Parsed = { readonly item: Item; readonly references: ReadonlyArray<Reference> };

const parseRow = (row: string, position: number): Parsed => {
  const [codename = "", name = "", type = "", collection = "", langs = "", date = "", page, uses] =
    row.split("|").map((cell) => cell.trim());
  const languages = langs.split(",");
  const links = (uses ?? "").split(";").flatMap((part) => {
    const [field = "", targets = ""] = part.split(">").map((text) => text.trim());
    return targets
      .split(",")
      .map((target) => target.trim())
      .filter(Boolean)
      .map((to) => ({ field, to }));
  });

  return {
    item: {
      id: `sample-${position}`,
      codename,
      name,
      type,
      collection,
      hasUrl: page === "yes",
      variants: languages.map((language) => ({
        language,
        workflowStep: "published",
        lastModified: `${date}T09:00:00Z`,
      })),
    },
    references: languages.flatMap((language) =>
      links.map(({ field, to }) => ({ from: codename, to, language, field })),
    ),
  };
};

const parsed = rows.trim().split("\n").map(parseRow);

export const sampleSnapshot: Snapshot = {
  source: "sample",
  environmentId: null,
  scannedAt: "2026-12-28T09:00:00Z",
  languages: ["en", "de", "fr"],
  items: parsed.map(({ item }) => item),
  references: parsed.flatMap(({ references }) => references),
};
