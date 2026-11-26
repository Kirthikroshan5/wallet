# Put Wallet on your iPhone (no Mac needed)

Wallet is a web app. You put its files on a free website once. Then you add it to your Home Screen, and it opens like a normal app, full screen with its own icon.

**Your money data never goes to that website.** The website only holds the app itself (these files). Everything you type is stored only on your iPhone. Backups go to your iCloud Drive.

You do this once and it takes about 10 minutes, all on your iPhone in Safari.

---

## 1. Unzip the files

1. Save **Wallet-web.zip** to the Files app (tap it, then **Save to Files**, then iCloud Drive or On My iPhone).
2. In Files, tap the zip. A folder called **wallet-web** appears.

## 2. Make a free GitHub account

GitHub is a free service that hosts websites like this one.

1. In Safari go to **github.com** and tap **Sign up**.
2. Follow the steps (email, password, username) and confirm your email.

## 3. Create a place for the app

1. Signed in to github.com, tap the **+** at the top, then **New repository**.
   If you can't see it, open github.com/new instead.
2. Repository name: **wallet**
3. Choose **Public**. Free websites need this, and only the app's code is public, never your data.
4. Tap **Create repository**.

## 4. Upload the files

1. On the new repository page, tap **uploading an existing file**, or **Add file › Upload files**.
2. Tap **choose your files**, then **Browse**, open the **wallet-web** folder, tap **Select**, then **Select All**, then **Open**.
   You should see 10 files: index.html, app.js, style.css, icons.js, sw.js, manifest.webmanifest, the 3 .png icons, and these instructions.
3. Scroll down and tap **Commit changes**.

## 5. Turn on the website

1. In the repository, tap **Settings**. On a phone it can be under the **…** menu.
2. Tap **Pages** in the list.
3. Under **Build and deployment › Branch**, choose **main** and **/ (root)**, then tap **Save**.
4. Wait about 1–2 minutes and refresh. The page shows your address, like
   **https://YOUR-USERNAME.github.io/wallet/**

## 6. Add it to your Home Screen

1. Open that address in **Safari**.
2. Tap the **Share** button, then **Add to Home Screen**.
3. Make sure **Open as Web App** is switched on, then tap **Add**.
4. From now on, **always open Wallet from its Home Screen icon.** Its data is kept separate from Safari tabs.

## 7. First use

1. **Accounts:** tap each account and type today's balance. For credit cards, type what you owe, the limit and the due day.
2. **More › Budgets:** set monthly budgets, including Travel (Tube, Bus, Coach, Train).
3. **More › Recurring bills:** add rent, phone, council tax and so on.
4. **More › Back up to iCloud Drive:** tap it, choose **Save to Files › iCloud Drive**, then tap **Save**.
   Do this every week or so. The app reminds you on Home.

To move to a new phone, or if something goes wrong: add the app again, then use **More › Restore from a backup** and pick your latest backup file from iCloud Drive.

---

## Good to know

- **Works offline.** After the first open, it works without internet. Only the live £ ↔ ₹ rate needs a connection, and you can always type your own rate.
- **Bill reminders** appear on the Home screen 3 days before. The app can't send pop-up notifications.
- **Budget alerts** show at the top of the app when a budget reaches 80% and 100%.
- **Don't delete the Home Screen icon** without making a backup first. Deleting it also deletes its data.
- **Updating the app later:** upload the new files to the same GitHub repository (they replace the old ones). Your data on the phone is kept.
