# Changelog

## 0.1.3

- When Postrippl refuses a request, the node shows why (for example "Caption too long for X") instead of a general "Bad request". A wrong API key now says where to create a new one.

## 0.1.2

- **Scheduled For** follows the workflow's time zone. A time from the date picker was read in the n8n server's zone, so posts could go out hours early or late.

## 0.1.1

- The account picker no longer shows each account's avatar link.
- One description for the node and the trigger in n8n's node search.

## 0.1.0

- Postrippl node: create (publish now, schedule or draft, with media links or uploaded files), get, delete and list posts; list connected accounts.
- Postrippl Trigger: fires when a post is published, or fails, on a platform.
- Postrippl API credential (API key from Settings > API).
