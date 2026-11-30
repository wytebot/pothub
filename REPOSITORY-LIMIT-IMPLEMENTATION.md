# GitHub repository Free/Premium allowance

- Free allowance: 10 repositories total, counting the account's existing repositories.
- Codelab counts repositories from GitHub pagination metadata, displays total and remaining allowance.
- Free Codelab listing is capped to the 10 most recently updated repositories.
- Creating a repository is blocked when Free has already reached 10; user receives upgrade message.
- Premium loads the accessible repository catalog (paged).
- Deleting a repo updates the displayed count; creating one increments it.
- Billing UI wording describes the same account-total policy.

Flutterwave V4 billing is not migrated in this patch. Official docs were inaccessible due DNS/network outage; current billing remains V3 rather than risking an incorrect V4 payment integration.
