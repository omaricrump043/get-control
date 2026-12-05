# Get Control web app

Requires Node 22.13 or later. No dependency installation step.

## Local preview

Run `DEMO_MODE=1 ACCOUNT_DB=/tmp/get-control-demo.sqlite node server.mjs` and open http://localhost:4178. Use a made-up email address. The demo displays the verification code on screen and simulates checkout. It sends no email and charges no card. Run a separate preview with a new database path to start with fresh account data.

## Hosted setup

Set these environment variables in the host:

- `APP_ORIGIN` to your exact HTTPS site origin.
- `ACCOUNT_DB` to a SQLite file on a persistent volume outside the public directory. Restrict access to the volume and back it up. Run a single service instance with this setup.
- `AUTH_SECRET` to a random secret of at least 32 characters.
- `RESEND_API_KEY` and `EMAIL_FROM` for sign-in codes. Use a verified sending domain.
- `STRIPE_SECRET_KEY` to a test key for staging. Use the live key only after testing and once ready to accept payments.

The account starts a single 72-hour trial after email verification. The server records its expiration and the browser returns to the offer after expiration. Stripe Checkout uses the verified email and a one-time $9.99 USD card payment. Access is granted only when a successful, matched Checkout Session is verified. Review taxes, support contact information, refund behavior, and production checkout before launch.

Plan answers and progress are saved in the current browser. Account access can be restored by signing in on another browser, but progress requires a private backup and restore. Previous prototype trial timestamps are ignored.

## Marketing list

Sign-in email verification is separate from the optional marketing checkbox. Run `ACCOUNT_DB=/path/to/accounts.sqlite node export-consented.mjs` on the trusted host for a JSON export of current opt-ins. Avoid uploading this file to public storage. A signed-in user can turn marketing off in Privacy & data. Automated campaigns are not configured. When connecting an email platform, honor both account opt-outs and the platform’s campaign unsubscribe list. Configure required sender details and unsubscribe handling.

## Owner email and delivery tracking

Set `OWNER_EMAIL` in the host to the inbox that should receive new verified marketing opt-ins. Sign-in codes go to the user. Owner notifications are queued after a verified opt-in, retried if the provider request fails, and stored with the provider message ID when accepted. Production delivery and bounces are visible in the Resend Emails dashboard. An accepted request is not a guarantee of inbox placement. To verify before launch, use a real test address on the hosted build and confirm both the sign-in code and owner notification arrive.

Open `/record` for a camera-ready puff-counter demo. It runs without an account and uses a disposable count that resets on refresh.

## Deploy on Render

Put the contents of this directory at the root of a private Git repository and connect it as a Render Blueprint. The included configuration runs one Node web service with a persistent 1 GB disk and a `/health` endpoint. Render provides an HTTPS URL. For a custom domain, attach it in Render and set `APP_ORIGIN` to that exact HTTPS origin. Use that origin consistently for the app and Stripe return links.

Create the Stripe event destination at `https://YOUR-APP/api/stripe/webhook` and subscribe to `checkout.session.completed`. Set `STRIPE_WEBHOOK_SECRET` to that endpoint's signing secret in Render. The webhook verifies the signature and confirms the paid Checkout Session with Stripe before granting access, including when the buyer closes the tab. The return flow also verifies payment for immediate access. Use the Stripe key and endpoint secret from the same mode.

Before distributing the public link, use a staging instance with Stripe test credentials and a separate database. Test a real sign-in code, owner notification, test checkout, purchase recovery after leaving checkout, and the first screens on iPhone Safari, Android Chrome, and a desktop browser. Use a separate production database when switching to live payments.
