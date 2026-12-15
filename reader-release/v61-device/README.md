# Optional remembered browser for AVE Reader V6.1

Based on the deployed b3dc7846 study closeout. Device trust is never selected
automatically. An authorized learner can choose seven days (default) or 30,
with a fixed expiration and explicit revocation. The original sign-in and
Passkey remain available. No original learner secret is stored by the browser
or this separate table.

Run local verification with PHASE=verify python3 reader-release/v61-device/deploy_device.py.
Keep production credentials out of all fixtures.

Before using the existing reader workflow manual device mode, independently
verify the exact separate schema and the actual app account's table permissions
in the authorized host console. DDL is not executed by Actions. There is no
public installer or health probe. Once independently verified and approved,
schema_receipt holds the exact approved release ID and verified SQL SHA-256
joined by a colon. It is a receipt, not a database credential. Preserve the
owner, production environment and pause guards; neither opening nor merging
this PR triggers the device job.

Rollback disables device renewal and restores the exact prior entry without
dropping the new table. Existing short sessions expire under the prior policy.
There is no change to the directory release, DNS, or reader learning history.
