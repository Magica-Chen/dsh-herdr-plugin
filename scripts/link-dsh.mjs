#!/usr/bin/env node
// 开发用：把 node_modules/@deepseek-ai 链到本机 DSH 安装里的同名目录，
// 让 typecheck / build / test 使用与运行时完全相同的 DSH 包（运行时 DSH 本就从自身安装解析这些包）。
// 查找顺序：DSH_INSTALL_DIR 环境变量 → PATH 上 `dsh` 可执行文件的真实路径。
import { existsSync, lstatSync, mkdirSync, readlinkSync, realpathSync, rmSync, symlinkSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const repoRoot = resolve(dirname(fileURLToPath(import.meta.url)), '..')
const target = join(repoRoot, 'node_modules', '@deepseek-ai')

function findDshInstall() {
  if (process.env.DSH_INSTALL_DIR) return resolve(process.env.DSH_INSTALL_DIR)
  let bin
  try {
    const cmd = process.platform === 'win32' ? 'where' : 'which'
    bin = execFileSync(cmd, ['dsh'], { encoding: 'utf8' }).split(/\r?\n/)[0].trim()
  } catch {
    return undefined
  }
  if (!bin) return undefined
  // <install>/lib/bin.js → <install>
  let dir = dirname(realpathSync(bin))
  while (dir !== dirname(dir)) {
    if (existsSync(join(dir, 'node_modules', '@deepseek-ai', 'cordis', 'package.json'))) return dir
    dir = dirname(dir)
  }
  return undefined
}

const install = findDshInstall()
if (!install) {
  console.error('link-dsh: DSH installation not found. Install it (npm i -g @deepseek-ai/dsh) or set DSH_INSTALL_DIR to its package directory.')
  process.exit(1)
}
const source = join(install, 'node_modules', '@deepseek-ai')
if (!existsSync(join(source, 'cordis', 'package.json'))) {
  console.error(`link-dsh: ${source} does not contain @deepseek-ai/cordis`)
  process.exit(1)
}

let current
try {
  current = lstatSync(target)
} catch {}
if (current?.isSymbolicLink() && resolve(dirname(target), readlinkSync(target)) === source) {
  process.exit(0)
}
if (current) rmSync(target, { recursive: true, force: true })
mkdirSync(dirname(target), { recursive: true })
symlinkSync(source, target, process.platform === 'win32' ? 'junction' : 'dir')
console.log(`link-dsh: node_modules/@deepseek-ai -> ${source}`)
