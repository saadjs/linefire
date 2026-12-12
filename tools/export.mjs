import { readFileSync } from "node:fs";

const read = (path, encoding = "utf8") => readFileSync(new URL("../" + path, import.meta.url), encoding);
const data = (path, mime) => "data:" + mime + ";base64," + read(path, "base64");
const scripts = [];
const licenses = [];
const css = read("style.css").replace(/url\("(fonts\/[^"]+)\.woff2"\)/g, (_, name) => {
  licenses.push(read(name + "-LICENSE.txt"));
  return 'url("' + data(name + ".woff2", "font/woff2") + '")';
});

const html = read("index.html")
  .replace('href="mark.svg"', () => 'href="' + data("mark.svg", "image/svg+xml") + '"')
  .replace('<link rel="stylesheet" href="style.css">', () => "<style>\n" + css + "</style>")
  .replace(/  <script defer src="([^"]+)"><\/script>\n/g, (_, path) => {
    scripts.push("<script>\n" + read(path) + "</script>");
    return "";
  })
  .replace("</body>", () => scripts.join("\n") + "\n</body>")
  .replace("</html>", () => "<!-- Font licenses\n" + licenses.join("\n") + "\n-->\n</html>");

process.stdout.write(html);
