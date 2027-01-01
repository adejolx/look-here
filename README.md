# Look Here

Pause any page, click what's wrong, write a note, and download a report anyone can read. Only the reviewer needs the extension.

![A paused web page with one button lit and a note open beside it](store/1-note.png)

## Install

1. Download this repository (**Code**, then **Download ZIP**) and unzip it.
2. Open `chrome://extensions` (Brave: `brave://extensions`).
3. Turn on **Developer mode**.
4. Choose **Load unpacked** and pick the `extension` folder.
5. Pin the button from the puzzle-piece menu.

It needs Chrome or Brave 127 or newer.

## Use

| Action | Windows, Linux | Mac |
|---|---|---|
| Pause the page, or go back to using it | Ctrl+Shift+X | ⇧⌘X |
| Open your notes | Ctrl+Shift+E | ⇧⌘E |
| Close what is open, then exit. Notes are kept | Escape | Escape |
| Draw a box | Ctrl+B | ⌘B |
| Draw an arrow | Ctrl+Shift+L | ⇧⌘L |
| Cover something private | Ctrl+Shift+H | ⇧⌘H |
| Tag the note | Ctrl+1 to Ctrl+9 | ⌘1 to ⌘9 |
| Settings: colors and all shortcuts | ? | ? |

If another tool already uses a browser shortcut, the browser leaves it empty. Set your own at `chrome://extensions/shortcuts`.

To change the colors, press the sliders button on the bar (or ?) and pick one. The glass stays the same, and your choice applies everywhere.

To delete a note, click its pin, press **⋯** in the note box and choose **Delete note**, or select the pin and press the Delete key. Undo appears right away. To delete several, press **Select** in the notes list, click the notes, then **Delete**. One Undo brings them all back.

One note covers one screen. To reach the rest of a page, press **Use page**, scroll, then pause again.

Add or delete tags with **⋯**, then **Edit tags**, in the note box. Notes you already saved keep a deleted tag.

For a pull request, press the button on its GitHub page and choose **Start review**, or paste the link in the notes drawer. Files go to `Downloads/pr-reviews/<repo>-<number>/`.

## Privacy

The full policy is in [PRIVACY.md](PRIVACY.md).

- Nothing leaves your computer. The extension makes no network requests.
- It can see a page only after you press its button on that page.
- Values in page addresses that look like passwords or keys are replaced with `hidden`.
- A site can tell that this extension is installed. Hiding that stopped it working on some sites.
- The font is Archivo, under the licence in `extension/fonts/OFL.txt`.

## Security

Saved notes can be opened only by the extension's own pages. Websites cannot load its screens. Anything a page supplies is cleaned in `safe.js` before it is saved or sent.

## Build the store package

`./package.sh` writes `dist/look-here-<version>.zip`. There is no build step: the files in `extension` are what runs.

## License

[MIT](LICENSE). The Archivo font keeps its own license, in `extension/fonts/OFL.txt`.
