/**
 * Generate transparent Beebas bee assets from the source logo.
 *
 * Removes the solid background with an edge flood-fill (the white wings are
 * enclosed by black outlines, so they survive), trims transparent padding,
 * and emits:
 *   - public/bee.png       master transparent asset (used by <BeeMark />)
 *   - app/icon.png         Next.js favicon (replaces generated icon.tsx)
 *   - app/apple-icon.png   Next.js apple icon (replaces apple-icon.tsx)
 *
 * Usage: node scripts/generate-bee-assets.mjs [path/to/source.png]
 */
import sharp from 'sharp'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const SRC = process.argv[2] ?? 'C:/Users/Munir/Downloads/file.png.png'

const TOLERANCE_SQ = 32 * 32 // colour distance tolerance for the background

async function removeBackground() {
  const { data, info } = await sharp(SRC).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const { width, height, channels } = info
  if (channels !== 4) throw new Error(`expected RGBA, got ${channels} channels`)

  // Background colour = average of the four 4x4 corner patches.
  const corners = [
    [0, 0],
    [width - 4, 0],
    [0, height - 4],
    [width - 4, height - 4],
  ]
  let br = 0, bg = 0, bb = 0
  for (const [x0, y0] of corners) {
    for (let y = y0; y < y0 + 4; y++) {
      for (let x = x0; x < x0 + 4; x++) {
        const i = (y * width + x) * channels
        br += data[i]; bg += data[i + 1]; bb += data[i + 2]
      }
    }
  }
  const n = 4 * 4 * 4
  const bgc = { r: Math.round(br / n), g: Math.round(bg / n), b: Math.round(bb / n) }
  console.log(`background: rgb(${bgc.r},${bgc.g},${bgc.b}) on ${width}x${height}`)

  const matchesBg = (idx) => {
    const dr = data[idx] - bgc.r
    const dg = data[idx + 1] - bgc.g
    const db = data[idx + 2] - bgc.b
    return dr * dr + dg * dg + db * db <= TOLERANCE_SQ
  }

  // BFS flood-fill from every border pixel; only background connected to the
  // outside is made transparent (interior whites, e.g. wings, are kept).
  const transparent = new Uint8Array(width * height) // 1 = clear
  const queue = new Int32Array(width * height)
  let head = 0
  let tail = 0
  const push = (p) => {
    if (!transparent[p]) {
      transparent[p] = 1
      queue[tail++] = p
    }
  }
  for (let x = 0; x < width; x++) {
    const top = x
    const bottom = (height - 1) * width + x
    if (matchesBg(top * channels)) push(top)
    if (matchesBg(bottom * channels)) push(bottom)
  }
  for (let y = 0; y < height; y++) {
    const left = y * width
    const right = y * width + (width - 1)
    if (matchesBg(left * channels)) push(left)
    if (matchesBg(right * channels)) push(right)
  }
  while (head < tail) {
    const p = queue[head++]
    const x = p % width
    const y = (p / width) | 0
    const step = (np) => {
      if (!transparent[np] && matchesBg(np * channels)) push(np)
    }
    if (x > 0) step(p - 1)
    if (x < width - 1) step(p + 1)
    if (y > 0) step(p - width)
    if (y < height - 1) step(p + width)
  }

  let cleared = 0
  for (let p = 0; p < width * height; p++) {
    if (transparent[p]) {
      data[p * channels + 3] = 0
      cleared++
    }
  }
  console.log(`cleared ${cleared} pixels (${Math.round((cleared / (width * height)) * 100)}%)`)

  return sharp(data, { raw: { width, height, channels } })
    .trim({ threshold: 8 }) // drop fully transparent border
    .png()
    .toBuffer()
}

function fitSquare(buffer, size, fill = 0.86) {
  const inner = Math.round(size * fill)
  const pad = Math.floor((size - inner) / 2)
  return sharp(buffer)
    .resize(inner, inner, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }, // transparent, not black
    })
    .extend({
      top: pad,
      bottom: size - inner - pad,
      left: pad,
      right: size - inner - pad,
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer()
}

const master = await removeBackground()
const meta = await sharp(master).metadata()
console.log(`master (trimmed): ${meta.width}x${meta.height}, alpha=${meta.hasAlpha}`)

const outputs = [
  { buf: master, out: path.join(ROOT, 'public', 'bee.png') }, // UI master
  { buf: await fitSquare(master, 64), out: path.join(ROOT, 'app', 'icon.png') },
  { buf: await fitSquare(master, 180), out: path.join(ROOT, 'app', 'apple-icon.png') },
]
for (const { buf, out } of outputs) {
  await sharp(buf).toFile(out)
  const m = await sharp(out).metadata()
  console.log(`wrote ${path.relative(ROOT, out)} ${m.width}x${m.height} alpha=${m.hasAlpha}`)
}