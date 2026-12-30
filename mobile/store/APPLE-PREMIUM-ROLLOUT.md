# Recipe Reborn Apple Premium rollout

This is an unreleased billing candidate based on e7d218b. It supersedes the existing-access-only design on iOS once tested. Android checkout remains disabled. The iOS walkthrough branch a2c86eb supplied the guided practice, speech, weekly cooking ideas, feedback and offline saved recipes. Expo listed 8c69900* for build 34. That exact revision was unavailable across the fetched branches. Compare against the installed version before replacing it.

## Catalog

Both US products are in Recipe Reborn Premium. The monthly ID is com.recipereborn.app.premium.monthly and the annual ID is com.recipereborn.app.premium.yearly. The US prices match the website at $9.99 monthly and $99 annually up front. Apple shows the first week free on each, with no offer end date. Only the US is enabled for sale. Both products give identical access. Both are at level 1. Review notes for each plan were saved and verified after reload. Check switching in sandbox. Avoid enabling the separate 12-month installment option.

Apple shows the Paid Apps Agreement, payout account and W-9 as Active. The products are still in Prepare for Submission.

## Staging

1. Install locked dependencies at the repository root and in mobile. Back up the target PostgreSQL database. Apply the additive migration 20261221000000_apple_membership to an isolated staging database first and regenerate Prisma Client. Apply before shipping any code that selects the new fields.
2. In the server secret manager set APPLE_STORE_ENV to Sandbox for staging. Configure APPLE_IAP_KEY with the Apple In-App Purchase private key, APPLE_IAP_KEY_ID with its key ID, APPLE_IAP_ISSUER with the issuer ID and APPLE_ROOTS_BASE64 with comma-separated base64 DER Apple root certificates from Apple PKI. Never place these in mobile variables, chat or source. Configure App Store Server Notifications V2 at /api/apple/notifications on that environment. Verify a test notification.
3. Build a signed iOS candidate with EXPO_PUBLIC_API_BASE_URL pointing to staging. Keep com.recipereborn.app. Verify the final generated build number exceeds 34 since production EAS auto-increments. Check StoreKit linking and the deployment target in the native build.
4. Test a new account, both localized offers, trial eligibility, cancel, deferred approval, purchase, restore after reinstall, wrong account, renewal, expiry, revocation, grace, switching and repeat notification delivery. Verify that an active web subscriber cannot start a duplicate purchase. Confirm the standard trial limits of 15 recipes/imports combined and two meal plans, then the paid allowance. Test deletion using only a disposable account. Verify offline recipe separation across accounts.

## Release gates

Use separate production secrets, database and production notifications. Each server accepts one environment. Set EXPO_PUBLIC_SANDBOX_API_BASE_URL to a distinct HTTPS sandbox origin in the production iOS build profile. Use separate signing secrets for mobile sessions and separate databases. Set EXPO_PUBLIC_API_BASE_URL to the live API. The signed StoreKit app transaction selects the server before login and partitions local credentials and SQLite. Verify on TestFlight and with production StoreKit before release. Check the failure and retry screen when Apple cannot verify the installation. Never enable sandbox receipts against live account balances. Confirm that web billing remains independent. Test a restore after relaunch and verify storefront prices before attaching both products to the new version.

Capture subscription review screenshots and a real-device recording on the current iOS release showing launch, sign-up, login, paid access, recipe creation and saving, reporting, restore and disposable account deletion. Omit passwords and personal details. Replace build 34's existing-access-only notes and reply to the original review case with verified instructions and a working reviewer account. Publish the promotion only after the download link and trial work.

## Local evidence

Server and mobile TypeScript checks, mock subscription tests, the existing consumption-only scan, simulated routing isolation, signup, reporting, URL checks, Swift syntax parsing and the Expo iOS JavaScript export passed. No Xcode compilation, live database migration, sandbox charge, production deployment or App Review submission is represented by those checks.
