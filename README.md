# Kilig Quest

A small game that ends in a confession. One person writes the message and questions, the other plays six short levels and sends an answer back as a link. No server, no accounts, nothing stored.

## What is in this folder

| File | What it does |
| --- | --- |
| `index.html`, `app.js`, `style.css`, `codec.js` | The game the other person plays. This is the link you send. |
| `make.html`, `make.js` | The maker page for you. Edit questions, get a link. |
| `confession.json` | The message and questions the plain site link plays. Edit this to change what the short link shows. |
| `manifest.webmanifest`, `icon.svg` | Lets people add it to their home screen like an app. |

## Put it online with GitHub Pages (works from a phone)

1. On github.com, tap **New repository**. Name it `kilig-quest`. Choose **Public**. Create it.
2. Tap **uploading an existing file** and upload every file in this folder (including `.nojekyll`). Commit.
3. Open **Settings > Pages**. Under Source choose **Deploy from a branch**, branch `main`, folder `/ (root)`. Save.
4. After about a minute your site is at `https://YOUR-USERNAME.github.io/kilig-quest/`.

That address is the short link. Opening it starts the game right away.

## Make your own questions

- Open `https://YOUR-USERNAME.github.io/kilig-quest/make.html`, fill everything in, and tap **Make my link**.
- You get a link that carries your message inside it. It works immediately and keeps your letter out of the repository.
- If you want the short link to play your version, copy the file text the maker shows and paste it into `confession.json` on GitHub.

## Privacy

A free GitHub Pages site is public. Anything in `confession.json` can be read by anyone who finds the repository. For a private message, use the long link from the maker page and leave `confession.json` as the sample.

## Question types

- `choice`: up to 4 options, optional `right` index (0 to 3, or -1 for any answer), and a funny `r` reaction per option.
- `scale`: a 1 to 10 slider with `low` and `high` labels.
- `text`: they type a short answer you read in the report.

`{from}` and `{to}` inside any text are replaced with the names.
