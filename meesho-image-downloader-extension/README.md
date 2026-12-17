# Meesho Image Downloader (Chrome extension)

Reads the Meesho product page **you have open** and lets you download its images. No server, no login, no remote code.

## Install
1. Open `chrome://extensions`
2. Turn on **Developer mode** (top right)
3. Click **Load unpacked** and select this folder (`meesho-image-downloader-extension`)
4. Click the puzzle icon and **pin** the extension
5. Open a Meesho product page (e.g. https://www.meesho.com/s/p/jv5u5u) and wait for it to finish loading
6. Scroll through the product gallery / click its thumbnails so all images load
7. Click the extension, then **Fetch Images**. If some are missing, load more in the page and click **Refresh Images**

## Use
Tick images and press **Download Selected**, press **Download All as ZIP**, or use the per-image **Download** button. Click a thumbnail to enlarge it.
Files are named `meesho-<product-name>-<product-id>-01.jpg` etc. Images are saved as the original files (ZIP uses no compression).

## Permissions
`activeTab`, `scripting`, `downloads`; host access only to `*.meesho.com` and `*.meeshosupply.com`. JSZip is bundled in `lib/`.
