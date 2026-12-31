# n8n-nodes-postrippl

This is an n8n community node. It lets you use [Postrippl](https://postrippl.com) in your n8n workflows.

Postrippl is a social media scheduler. One post can be published, scheduled or saved as a draft on Instagram, TikTok, YouTube, X, LinkedIn, Facebook, Threads, Pinterest, Bluesky and Discord.

[n8n](https://n8n.io/) is a [fair-code licensed](https://docs.n8n.io/sustainable-use-license/) workflow automation platform.

[Installation](#installation)
[Operations](#operations)
[Credentials](#credentials)
[Compatibility](#compatibility)
[Usage](#usage)
[Example workflows](#example-workflows)
[Resources](#resources)
[Version history](#version-history)

## Installation

Follow the [installation guide](https://docs.n8n.io/integrations/community-nodes/installation/) in the n8n community nodes documentation, and install `n8n-nodes-postrippl`.

## Operations

### Postrippl

**Post**

- **Create**: publish now, schedule for later, or save as a draft. Pick one or more connected accounts, write a caption, and add up to 4 images or 1 video, either as public links or as binary files from earlier nodes. Optional fields: a different caption per account, Pinterest board, title and link, TikTok privacy, and sending to TikTok drafts.
- **Get**: one post, with its status on each platform and any failure reason.
- **Get Many**: your posts, newest scheduled first, filtered by status (scheduled, published, failed or draft).
- **Delete**: delete a post and cancel anything still waiting to publish. This can't be undone.

**Account**

- **Get Many**: the social accounts connected in Postrippl, with their IDs. Pinterest accounts include their boards.

The node can also be used as a tool by n8n's AI Agent.

### Postrippl Trigger

Starts a workflow when a post is **published**, or when it **fails**, on a platform. A post sent to three platforms fires three times, once per platform, with the platform, account, caption, media, the published link or the failure reason.

The trigger checks Postrippl on the polling schedule you set. When you activate a workflow, results from before that moment don't fire it.

## Credentials

You need a Postrippl account with a paid plan or a free trial.

1. In Postrippl, open **Settings > API** ([postrippl.com/posts?settings=api](https://postrippl.com/posts?settings=api)) and create an API key. It starts with `pr_`.
2. In n8n, create a **Postrippl API** credential and paste the key.

n8n checks the key when you save the credential. Each key acts for you and your team, and you can revoke it in Postrippl at any time.

The API allows 60 requests a minute and 100 posts or uploads an hour per person, shared across all your keys.

## Compatibility

Built with `@n8n/node-cli` 1.7 and `n8n-workflow` 3.7, using community node API version 1. It has no runtime dependencies.

## Usage

- **Accounts**: connect social accounts in Postrippl first ([postrippl.com/sns](https://postrippl.com/sns)). They then appear in the node's account list. To pick accounts with an expression, use the IDs from **Account > Get Many**.
- **Media**: a post takes up to 4 images, or 1 video. Public links go in **Media URLs**. To upload files from an earlier node (for example Google Drive or an HTTP Request that downloaded a file), add **Binary Fields** under Additional Fields and name the binary fields that hold them, such as `data`. Supported types: JPEG, PNG, GIF, WebP, MP4, MOV and WebM.
- **Schedule**: set **When** to Schedule and pick a time in the future, up to a year ahead. The time is in the workflow's time zone (Workflow settings > Timezone).
- **YouTube**: the caption's first line becomes the video title.
- **TikTok**: choose who can see the post with **TikTok Privacy**. It's required when posting to TikTok, unless you send the post to TikTok drafts.
- **Pinterest**: pick a board. The caption becomes the pin's description.

The node returns the post's ID and status. Use **Post > Get** with that ID, or the trigger, to follow each platform's result.

## Example workflows

Ready to import: four [workflow templates](templates/README.md) for Google Sheets, Google Drive, a blog and Slack.

**Share new blog posts on every account**

RSS Feed Trigger → Postrippl (Post > Create, When: Publish Now, Caption: `{{ $json.title }} {{ $json.link }}`).

**Post an image from Google Drive tomorrow morning**

Google Drive (Download file) → Postrippl (Post > Create, When: Schedule, Scheduled For: `{{ $now.plus(1, 'day').set({ hour: 9, minute: 0 }) }}`, Additional Fields > Binary Fields: `data`).

**Get told when a post fails**

Postrippl Trigger (Event: Post Failed) → Slack or Gmail, with `{{ $json.platformName }}`, `{{ $json.account }}` and `{{ $json.failureReason }}`.

**Log every published post in a sheet**

Postrippl Trigger (Event: Post Published) → Google Sheets (Append row) with `{{ $json.publishedUrl }}`, `{{ $json.platformName }}` and `{{ $json.publishedAt }}`.

## Resources

- [n8n community nodes documentation](https://docs.n8n.io/integrations/#community-nodes)
- [Postrippl API reference](https://postrippl.com/docs/api)
- [Postrippl](https://postrippl.com)
- Help: [help@postrippl.com](mailto:help@postrippl.com) or [open an issue](https://github.com/postrippl/n8n-nodes-postrippl/issues)

## Version history

See [CHANGELOG.md](CHANGELOG.md).
