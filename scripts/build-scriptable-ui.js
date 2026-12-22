// Builds standalone BibleApp/ui.html for iOS Scriptable WebView from index.html + css + js
const fs = require("fs");
const path = require("path");

const root = path.resolve(__dirname, "..");
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
const css = fs.readFileSync(path.join(root, "css/styles.css"), "utf8");
const engineJs = fs.readFileSync(path.join(root, "js/bible-engine.js"), "utf8");
const storageJs = fs.readFileSync(path.join(root, "js/storage.js"), "utf8");
const cloudJs = fs.readFileSync(path.join(root, "js/cloud-sync.js"), "utf8");
const studyJs = fs.readFileSync(path.join(root, "js/study-tools.js"), "utf8");
const kidsJs = fs.readFileSync(path.join(root, "js/kids-mode.js"), "utf8");
const appJs = fs.readFileSync(path.join(root, "js/app.js"), "utf8");

let out = html
  .replace(/<link rel="manifest"[^>]*>\s*/gi, "")
  .replace(/<link rel="icon"[^>]*>\s*/gi, "")
  .replace(/<link rel="apple-touch-icon"[^>]*>\s*/gi, "")
  .replace(
    /<link rel="stylesheet" href="\.\/css\/styles\.css"\s*\/>/i,
    `<style>\n${css.replace(/\.\.\/fonts\//g, "./fonts/")}\n</style>`
  )
  .replace(
    /<script src="\.\/js\/bible-engine\.js"><\/script>\s*<script src="\.\/js\/storage\.js"><\/script>\s*<script src="\.\/js\/cloud-sync\.js"><\/script>\s*<script src="\.\/js\/study-tools\.js"><\/script>\s*<script src="\.\/js\/kids-mode\.js"><\/script>\s*<script src="\.\/js\/app\.js"><\/script>/i,
    `<script>window.__SCRIPTABLE_MODE__ = true;</script>\n<script>\n${engineJs}\n</script>\n<script>\n${storageJs}\n</script>\n<script>\n${cloudJs}\n</script>\n<script>\n${studyJs}\n</script>\n<script>\n${kidsJs}\n</script>\n<script>\n${appJs}\n</script>`
  );

fs.writeFileSync(path.join(root, "BibleApp/ui.html"), out, "utf8");
console.log("Built BibleApp/ui.html (" + out.length + " bytes)");
