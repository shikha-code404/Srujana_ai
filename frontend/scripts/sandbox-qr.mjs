import React from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { QRCodeSVG } from "qrcode.react";
import sharp from "sharp";
import { writeFile, mkdir } from "node:fs/promises";
const url = process.argv[2] || "https://evconnect-web.onrender.com/sandbox";
const svg = renderToStaticMarkup(
  React.createElement(QRCodeSVG, {
    value: url,
    size: 2400,
    level: "H",
    marginSize: 4,
    fgColor: "#073f33",
    xmlns: "http://www.w3.org/2000/svg",
  }),
);
await mkdir("../Exhibition", { recursive: true });
await writeFile("../Exhibition/Sandbox.svg", svg);
await sharp(Buffer.from(svg)).png().toFile("../Exhibition/Sandbox.png");
console.log(url);
