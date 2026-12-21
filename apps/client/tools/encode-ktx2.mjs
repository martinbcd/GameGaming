// Copies <src> to <out>, encoding every PNG to KTX2 with the pinned basisu CLI (WASI build).
// UASTC for symbols and effects, ETC1S for big images (backgrounds), as basisu recommends.
// usage: node --no-warnings tools/encode-ktx2.mjs res bin/res-ktx2
import { WASI } from 'node:wasi'
import { openSync } from 'node:fs'
import { copyFile, mkdir, readFile, readdir, rm } from 'node:fs/promises'
import { devNull } from 'node:os'
import { join, relative } from 'node:path'

const [src, out] = process.argv.slice(2)
const wasm = await WebAssembly.compile(await readFile('.tools/basisu/basisu_st.wasm'))
const BIG = 512 * 512
const quiet = openSync(devNull, 'w') // basisu prints a banner per file; errors still go to stderr

async function* walk(dir) {
  for (const e of await readdir(dir, { withFileTypes: true }))
    if (e.isDirectory()) yield* walk(join(dir, e.name))
    else yield join(dir, e.name)
}

await rm(out, { recursive: true, force: true })
for await (const file of walk(src)) {
  const rel = relative(src, file).replaceAll('\\', '/')
  await mkdir(join(out, rel, '..'), { recursive: true })
  if (!rel.endsWith('.png')) {
    await copyFile(file, join(out, rel))
    continue
  }
  const png = await readFile(file)
  const pixels = png.readUInt32BE(16) * png.readUInt32BE(20) // IHDR width * height
  await copyFile(file, join(out, rel))
  const mode = pixels >= BIG ? ['-q', '255'] : ['-uastc']
  const args = ['basisu', '-ktx2', ...mode, '-quiet', rel, '-output_file', rel.replace(/\.png$/, '.ktx2')]
  const wasi = new WASI({ version: 'preview1', args, preopens: { '.': out }, stdout: quiet, returnOnExit: true })
  const code = wasi.start(await WebAssembly.instantiate(wasm, wasi.getImportObject()))
  if (code !== 0) throw new Error('basisu failed on ' + rel)
  await rm(join(out, rel))
}
console.log('encoded ' + src + ' -> ' + out)
