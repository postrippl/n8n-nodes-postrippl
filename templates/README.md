# Workflow templates

Four workflows to import in n8n: download a file, then in a new workflow open the menu and choose **Import from File**. Each one explains its setup in the yellow note.

| File | Title | What it does |
| --- | --- | --- |
| [google-sheets-to-social-media.json](google-sheets-to-social-media.json) | Schedule social media posts from Google Sheets to 10 apps with Postrippl | Schedules every row marked Ready, says what needs a fix, and writes down the link of each post that went live. |
| [google-drive-videos-to-tiktok-reels-shorts.json](google-drive-videos-to-tiktok-reels-shorts.json) | Post Google Drive videos to TikTok, Instagram Reels and YouTube Shorts with Postrippl | Drop videos in a folder and they go out one a day. |
| [blog-to-social-drafts-with-claude.json](blog-to-social-drafts-with-claude.json) | Turn new blog articles into LinkedIn, X and Threads drafts with Claude and Postrippl | Claude writes a text for each app when an article is out, and you review the draft. |
| [slack-alert-for-failed-posts.json](slack-alert-for-failed-posts.json) | Send Slack alerts for failed social media posts and a weekly recap with Postrippl | Tells your team why a post failed, and sums up the week on Monday. |

Tested on n8n 2.50 with stand-ins for Google, Slack, Claude and Postrippl.
