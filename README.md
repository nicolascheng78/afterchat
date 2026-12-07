# Afterchat
A private, read-only viewer for exported WhatsApp conversations. It does not restore to WhatsApp. First version: one conversation at a time, sender perspective, search, inline photos, and on-demand saved/playable attachments. No uploads, accounts, or external dependencies. If Remember is checked, each imported archive and its own view settings are stored in IndexedDB on that device. Close unloads the active chat. Open other local archives from Saved chats; Remove deletes only the selected saved copy. An existing saved chat appears automatically in the list after the update. Clearing browser data or switching browser profiles may remove or hide the saved copies. Keep the original ZIP somewhere safe. Archive and attachments stay on the device. GitHub Pages sees normal page visits, not chat content.

Serve the folder as a static site. On GitHub Pages: Settings → Pages → Deploy from a branch → main / (root). Do not add real exports to the repository. On current browsers, an extracted TXT works too, but does not include media. Unsupported media can be saved locally. Files use the limits shown in the interface.

### Full screen on iPhone
Open a conversation and tap the expand icon beside Search. This fills the web viewport. To remove Safari's address bar as well, add Afterchat to the Home Screen as a web app and launch it from the new icon. Choose the export once inside the Home Screen app if it doesn't share Safari's storage.

### Liquid Glass view
Open the contact header to see chat info, search, jump by date, and change appearance. Search highlights matches in the original conversation and navigates between them. The terrace wallpaper is original vector artwork. The interface adapts the look of the reference while remaining a read-only archive.

The custom month/day/year wheel is bounded by the earliest and latest dated messages in the imported archive. A date without messages jumps to the next available message. Use touch, a scroll wheel, or arrow keys.

Use **Contact info → Chat settings → Hide omitted media** to hide export placeholders. This applies to both reading and search; it leaves attachments and the original ZIP untouched.

The library opens directly to saved chats. On desktop it sits beside the conversation; on smaller screens Afterchat shows only one view at a time. Import a ZIP or TXT with the file picker or by dropping it onto the import area. The optional sample is fictional and is never added to the saved library.

This redesign leaves the existing IndexedDB version and stores unchanged. No personal exports are included. To roll back a deployed redesign, revert its commit and leave the Pages source unchanged.
