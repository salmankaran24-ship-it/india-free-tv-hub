# India Free TV Hub

A sleek, static web player and M3U playlist hub for **official, free-to-air Indian TV channels** across all languages (Hindi, English, Tamil, Telugu, Malayalam, Kannada, Bengali, Marathi, Punjabi, Gujarati, Odia, Assamese, and more) and categories (News, Entertainment, Movies, Sports, Music, Kids, Devotional, General). Built with plain HTML, CSS, JavaScript, and [hls.js](https://github.com/video-dev/hls.js/) — ready to host directly on **GitHub Pages**.

## Features

- **Dark TV-guide interface** — Responsive layout for desktop and mobile.
- **Live HLS playback** — Powered by `hls.js` (via jsDelivr CDN) with automatic native HLS fallback for Safari/iOS.
- **Search, Language & Category filters** — Filter by channel name, country, language, or category using the search bar, **Language dropdown**, and dynamic **Category filter pills** (`All`, `Favorites`, plus categories from `channels.json`).
- **Favorites** — Star channels to persist your favorites locally in `localStorage`.
- **Resilient error fallback** — Friendly banner with a **Retry** button and **Open stream URL** link whenever a stream is offline, CORS-blocked, or geo-restricted.
- **Playlist export** — One-click **Copy M3U Playlist URL** (dynamically computed from `window.location`) and **Download M3U** link for VLC and IPTV players.
- **Keyboard shortcuts** — `↑`/`↓` switch channel, `/` search, `F` toggle favorite, `M` mute/unmute.

## Watching in a Browser (GitHub Pages)

1. Push this directory to a GitHub repository.
2. Go to **Settings → Pages**.
3. Under **Build and deployment**, select **Deploy from a branch**, pick your main branch and root folder (`/` or `/free-tv-hub` depending on repo layout), then save.
4. Open the published GitHub Pages URL in any modern browser.

To run locally during development:

```bash
python3 -m http.server 8080
```

Then visit `http://localhost:8080`. (Opening `index.html` directly via `file://` will block `fetch('./channels.json')` in most browsers.)

## Using `playlist.m3u` in VLC or IPTV Apps

1. Click **Copy M3U Playlist URL** in the header (or click **Download M3U** to save `playlist.m3u`).
2. **VLC Media Player**:
   - Open VLC → **Media → Open Network Stream…** (or `Ctrl+N` / `Cmd+N`).
   - Paste the copied `playlist.m3u` URL (or open the downloaded file via **Media → Open File…**).
   - Open the Playlist panel (`Ctrl+L`) to browse channels.
3. **IPTV Apps** (Kodi, TiviMate, IPTV Smarters, IINA, mpv, etc.):
   - Add a new **M3U Playlist** using the copied URL or imported `playlist.m3u` file.

> **Tip:** If a channel fails to play in the browser because of CORS headers, opening the same stream in VLC or via the **Open stream URL** button usually works without browser restrictions.

## Files

| File | Purpose |
| --- | --- |
| `index.html` | Static app shell and player UI |
| `styles.css` | Dark TV-guide theme and responsive layout |
| `app.js` | Channel loading, `hls.js` player, search, filters, favorites, and playlist URL copy |
| `channels.json` | Channel catalog (`id`, `name`, `category`, `country`, `language`, `streamUrl`, `logo`, `accent`) |
| `playlist.m3u` | Standard `#EXTM3U` playlist generated from the same channel list |

## Content & Legal Note

This project includes **only official, free-to-air public broadcaster streams** that are publicly distributed over HTTPS HLS (`.m3u8`). It contains **no pirated streams, no scraped pay-TV feeds, and no DRM bypasses**. Stream availability depends on each broadcaster and may vary by region.

## Direct Links

**Live Browser Player (GitHub Pages):**

```text
https://salmankaran24-ship-it.github.io/india-free-tv-hub/
```

Open directly: [https://salmankaran24-ship-it.github.io/india-free-tv-hub/](https://salmankaran24-ship-it.github.io/india-free-tv-hub/)

**Raw M3U Playlist (for VLC / IPTV Apps):**

```text
https://raw.githubusercontent.com/salmankaran24-ship-it/india-free-tv-hub/main/playlist.m3u
```

