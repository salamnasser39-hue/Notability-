#!/usr/bin/env node
/**
 * InkNote PWA — Icon Generator
 * Run: node generate-icons.js
 * Requires: npm install canvas
 * 
 * Generates all required PWA icon sizes from the base SVG design.
 * If you prefer, you can use any online tool like:
 * https://maskable.app/ or https://realfavicongenerator.net
 */

const { createCanvas } = require('canvas');
const fs = require('fs');
const path = require('path');

const SIZES = [72, 96, 128, 144, 152, 192, 384, 512];
const iconsDir = path.join(__dirname, 'icons');

if (!fs.existsSync(iconsDir)) fs.mkdirSync(iconsDir, { recursive: true });

function drawIcon(canvas, size) {
  const ctx = canvas.getContext('2d');
  const r = size * 0.22; // corner radius

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, size, size);
  grad.addColorStop(0, '#667eea');
  grad.addColorStop(1, '#764ba2');

  // Rounded rect
  ctx.beginPath();
  ctx.moveTo(r, 0);
  ctx.lineTo(size - r, 0);
  ctx.quadraticCurveTo(size, 0, size, r);
  ctx.lineTo(size, size - r);
  ctx.quadraticCurveTo(size, size, size - r, size);
  ctx.lineTo(r, size);
  ctx.quadraticCurveTo(0, size, 0, size - r);
  ctx.lineTo(0, r);
  ctx.quadraticCurveTo(0, 0, r, 0);
  ctx.closePath();
  ctx.fillStyle = grad;
  ctx.fill();

  // Ink stroke path
  const pad = size * 0.2;
  const w = size - pad * 2;
  const h = size - pad * 2;

  ctx.beginPath();
  ctx.moveTo(pad, pad + h * 0.8);
  ctx.bezierCurveTo(
    pad + w * 0.3, pad + h * 0.1,
    pad + w * 0.5, pad + h * 0.5,
    pad + w * 0.6, pad + h * 0.35
  );
  ctx.bezierCurveTo(
    pad + w * 0.7, pad + h * 0.2,
    pad + w * 0.8, pad,
    pad + w, pad
  );

  ctx.strokeStyle = 'rgba(255,255,255,0.9)';
  ctx.lineWidth = size * 0.055;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.stroke();

  // Dot at end
  ctx.beginPath();
  ctx.arc(pad + w, pad, size * 0.06, 0, Math.PI * 2);
  ctx.fillStyle = 'white';
  ctx.fill();
}

SIZES.forEach(size => {
  const canvas = createCanvas(size, size);
  drawIcon(canvas, size);
  const buffer = canvas.toBuffer('image/png');
  const filePath = path.join(iconsDir, `icon-${size}.png`);
  fs.writeFileSync(filePath, buffer);
  console.log(`✓ Generated icon-${size}.png`);
});

console.log('\n✅ All icons generated in ./icons/');
