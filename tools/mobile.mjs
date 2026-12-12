import { execFileSync } from "node:child_process";
import { randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { BlockList } from "node:net";
import { networkInterfaces } from "node:os";
import { fileURLToPath } from "node:url";

const networks = Object.values(networkInterfaces()).flat().filter(entry =>
  entry.family === "IPv4" && !entry.internal && entry.cidr &&
  /^(10\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.)/.test(entry.address)
);
const wifi = process.argv[2] ? networks.find(entry => entry.address === process.argv[2]) : networks[0];
if (!wifi) {
  console.error("Connect to Wi-Fi and use the computer's private IPv4 address.");
  process.exit(1);
}

const subnet = new BlockList();
subnet.addSubnet(wifi.address, Number(wifi.cidr.split("/")[1]));
const path = "/" + randomBytes(6).toString("hex");
const html = execFileSync(process.execPath, [fileURLToPath(new URL("export.mjs", import.meta.url))]);

// Serve only the in-memory game at its temporary link. No directory access.
const server = createServer((req, res) => {
  if (!subnet.check(req.socket.remoteAddress) || req.url !== path || !["GET", "HEAD"].includes(req.method)) {
    res.writeHead(404).end();
    return;
  }
  res.writeHead(200, {
    "Content-Type": "text/html; charset=utf-8",
    "Content-Length": html.length,
    "Referrer-Policy": "no-referrer",
    "Cache-Control": "no-store"
  });
  res.end(html);
});
server.listen(0, wifi.address, () => {
  console.log("Open on the same Wi-Fi: http://" + wifi.address + ":" + server.address().port + path);
  console.log("Press Ctrl+C to stop sharing.");
});
