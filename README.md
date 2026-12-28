# Content impact explorer

> Unofficial proof of concept. It is not a supported Kontent.ai product.

A proof of concept custom app for Kontent.ai. It answers two questions:

- **Impact:** if this item changes, what else is affected, directly and further up the chain? Shown as a map, or as an indented list in narrow windows such as the Kontent.ai dialog.
  Each entry links to the item in Kontent.ai, except in the sample data.
- **Cleanup:** which published items does no other published item use?

The app only reads published content. It has no server code and never changes content. It needs an API key only if the environment uses secure access.

## Add it to Kontent.ai

The app is already hosted, so there is nothing to install or deploy.

1. In Kontent.ai, go to **Environment settings > Custom apps** and add an app with this URL: `https://content-impact-explorer.netlify.app`
2. Choose a display mode:
   - **Full screen** for the whole-project view.
   - **Dialog** to open the app on the item being edited, or on the one item selected in the content list. Kontent.ai opens it at 30% of the window width, bottom right. The app keeps that size, because the dialog is not moved when an app widens it and would run off the screen.
3. Open the app and choose **Scan published content**.

No parameters are needed. The app gets the environment ID from Kontent.ai.

### Environments with secure access

If [secure access](https://kontent.ai/learn/docs/security/secure-access/rest) is turned on for the Delivery API, each user enters a Delivery API key before scanning:

1. Create a separate Delivery API key for this app, with only the secure access permission and only the environments you need.
2. In the app, select **This environment uses secure access**, paste the key and scan.

How the app handles the key:

- It keeps the key in memory only. Closing or reloading the app forgets it, so a new scan asks for it again.
- It sends the key only to the Kontent.ai Delivery API, never to the host.
- It keeps a scan made with a key only until the browser tab is closed.

Kontent.ai recommends using API keys on a server rather than in a browser. Anyone who has the key can read the published content of its environments, so give it only to people who may see all of it, and revoke it when it's no longer needed. Don't put the key in the custom app's parameters.

## Try it without Kontent.ai

Open https://content-impact-explorer.netlify.app in a browser. Choose **Use sample data** for a fictional bank project, or enter an environment ID to scan its published content.

## What the hosted app does with your content

The host only serves the app's files. The scan runs in your browser, which reads published content directly from the Kontent.ai Delivery API and keeps the result in browser storage. The browser is told to allow data requests from the page only to the Delivery API. The app doesn't send your content to the host.

The hosted app updates automatically when a new version is released here. There is no uptime guarantee. If you need control over versions or availability, [host your own copy](#host-your-own-copy-optional).

## How the scan works

1. It reads every published item in each language from the Delivery API. This gives the field that holds each reference, including references inside rich text components.
2. It asks the used-in endpoint about every item. This adds references that step 1 can't see: the Delivery API leaves a linked item out of a field when the item isn't published in that language. These show as "Field not reported".

A scan takes roughly one request per published item, paced at no more than 25 per second. A 10,000-item project takes about 7 minutes. The result is saved in the browser until the next scan, unless the project is too large for browser storage.

https://github.com/user-attachments/assets/d8579058-b07a-4e1d-b8f3-2a2a0c93c780

https://github.com/user-attachments/assets/9359fab2-5325-47a6-9187-81bb8f0f50fd

## Limits

- **Published content only.** An item used only in a draft appears unused.
- **Secure access needs a key from each user.** The app has no server that could keep a shared key.
- **Unused doesn't mean safe to delete.** A website or app can request an item directly. Items with a filled-in URL slug are hidden from Cleanup by default for this reason.
- **Assets aren't covered.**
- **Results are per browser.** They aren't shared between users.

## Development

Requires Node.js 22 and pnpm.

```
pnpm install
pnpm build
pnpm preview
```

Open the address that `pnpm preview` prints.

Other commands: `pnpm dev` (development server over HTTPS with a self-signed certificate), `pnpm test`, `pnpm biome:check`, `pnpm lint`.

Netlify tests, builds and publishes every push to `main` to the hosted app, so **a push changes the app for everyone who uses it**. A failed test stops the update. Use a branch for changes that aren't ready to go live.

### Host your own copy (optional)

1. Run `pnpm build` and host the `dist` folder on any static host over HTTPS.
2. If the host sends `X-Frame-Options` or `Content-Security-Policy` headers, allow `https://app.kontent.ai` to frame the app.
3. Copy the other security headers from `netlify.toml`, especially if your users enter API keys.
4. Use your own URL when you add the custom app.

## Built with

- [custom-app-starter-react](https://github.com/kontent-ai/custom-app-starter-react): project setup
- [custom-app-sdk-js](https://github.com/kontent-ai/custom-app-sdk-js): environment and open item
- [stylesheet-generator](https://github.com/kontent-ai/stylesheet-generator) (`@kontent-ai/stylekit`): Kontent.ai look, font and controls
