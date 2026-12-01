# Research: sending email, SMS and push alerts

**Status:** open. Alerts are delivered in-app only. The other channels are placeholders that log
"not configured" and are never recorded as sent.

| Channel | Options to compare | Notes for India |
|---|---|---|
| Email | Amazon SES, SendGrid, Postmark, SMTP | Domain verification (SPF, DKIM) |
| SMS | MSG91, Twilio, Amazon SNS | DLT registration of sender and templates is required |
| Push | Web Push (VAPID), Firebase Cloud Messaging | Needs a service worker and user permission |

Decide: cost per message, delivery reporting, unsubscribe handling, and what health information may appear in a
message (a refill reminder names a medicine).

To plug one in, implement the `Channel` interface and call `registerChannel()` from `@medcompare/alerts-service`.
