import { readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { Resvg } from '@resvg/resvg-js'

// The mark lives in public/icon.svg; these PNGs are rasterised from that same drawing.
const publicDir = join(dirname(fileURLToPath(import.meta.url)), '..', 'public')
const source = readFileSync(join(publicDir, 'icon.svg'), 'utf8')
const bg = source.match(/<rect[^>]*fill="(#[0-9a-fA-F]{6})"/)[1]
const mark = source.match(
  /<g transform="translate\(10 10\) scale\(0\.8\)">([\s\S]*)<\/g><\/svg>/,
)[1]

// k is the mark's share of the canvas (0.8 matches icon.svg); radius is the corner radius as a share of the size.
function icon(size, { k = 0.8, radius = 0.22 } = {}) {
  const o = (100 - 100 * k) / 2
  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">
  <rect width="100" height="100" rx="${radius * 100}" fill="${bg}"/>
  <g transform="translate(${o} ${o}) scale(${k})">${mark}</g>
</svg>`
}

function png(svg, file) {
  const resvg = new Resvg(svg, {
    fitTo: { mode: 'width', value: Number(svg.match(/width="(\d+)"/)[1]) },
  })
  writeFileSync(file, resvg.render().asPng())
}

// Apple: full-bleed square, iOS rounds the corners itself.
// Maskable: full-bleed square, mark scaled to 72% so its corners stay inside the central 80% circle.
png(icon(180, { radius: 0 }), join(publicDir, 'apple-touch-icon.png'))
png(icon(192), join(publicDir, 'icon-192.png'))
png(icon(512), join(publicDir, 'icon-512.png'))
png(icon(512, { k: 0.72, radius: 0 }), join(publicDir, 'icon-maskable-512.png'))
console.log('wrote icons')
