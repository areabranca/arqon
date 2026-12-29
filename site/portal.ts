import {
  createElement,
  Box,
  Boxes,
  PanelsTopLeft,
  CodeXml,
  Terminal,
  Building2,
  Layers,
} from 'lucide'
import {
  repo,
  checked,
  products,
  kinds,
  published,
  verify,
  newest,
  versionPattern,
  type Product,
  type Manifest,
  type Entry,
} from './distribution'
import './portal.css'
import blender from './previews/blender.webp'
import pavilion from '../extensions/blender/demo.arq?raw'
import sketchup from './previews/sketchup.webp'
import vscode from './previews/vscode.webp'
import studio from './previews/studio.webp'
const kits = {
  zwcad: {
    name: 'ZWCAD 2024 Standard',
    platform: 'Windows · LISP + MCP',
    description: 'Review selected CAD entities with Codex, compare changes and preview Arqon drafts.',
  },
  blender: {
    name: 'Blender',
    platform: 'Blender 4.3+ · Node.js 22.12+',
    description: 'Import an .arq model as meshes, inspect BIM properties and render with Cycles.',
  },
  codex: {
    name: 'Codex',
    platform: 'Codex CLI · Node.js 22.12+',
    description:
      'Inspect multi-file projects, compare alternatives and validate changes with eight MCP tools.',
  },
  archicad: {
    name: 'Archicad 30',
    platform: 'Windows x64 · Source kit',
    description: 'Create native elements and review door and window changes in both directions.',
  },
  revit: {
    name: 'Revit 2027',
    platform: 'Windows x64 · Source kit',
    description: 'Build the Revit add-in to exchange walls, slabs, doors and windows on one level.',
  },
}
const icons = {
  sketchup: Box,
  blender: Boxes,
  studio: PanelsTopLeft,
  vscode: CodeXml,
  codex: Terminal,
  archicad: Building2,
  revit: Layers,
  zwcad: Layers,
}
const info = {
  sketchup: {
    name: 'SketchUp',
    art: sketchup,
    alt: 'Arqon import dialog in Chromium, showing the Atelier floor plan',
    platform: 'Windows · macOS',
    target: 'SketchUp Desktop 2024–2026',
    description: 'Import a building as editable groups and export classified geometry to .arq.',
    test: 'Compiler and dialog tested in Chromium. Ruby tests use a simulated host. Desktop validation pending. Unsigned RBZ.',
    steps: [
      'Open an empty SketchUp model. Choose Extensions → Extension Manager → Install Extension and select the RBZ.',
      'Choose Extensions → Arqon → Create export example. Review the eight groups, then choose Export classified .arq.',
      'Save a new file. Import it in another empty model and check the openings and storey elevation.',
    ],
    limits:
      'Export accepts axis-aligned rectangular objects. Live synchronisation and arbitrary meshes are outside this build. Follow your organisation’s policy for unsigned extensions.',
    docs: 'extensions/sketchup',
  },
  vscode: {
    name: 'VS Code',
    art: vscode,
    alt: 'Arqon source in the VS Code web test editor',
    platform: 'Windows · macOS · Linux',
    target: 'VS Code Desktop 1.90+',
    description:
      'Write .arq files with syntax highlighting, completion, formatting and diagnostics.',
    test: 'The language providers were tested with a simulated VS Code API. Desktop validation pending. The screenshot shows the web test editor.',
    steps: [
      'Open Extensions in VS Code Desktop. In the … menu choose Install from VSIX and select the downloaded file.',
      'Open a complete .arq file and press Ctrl+Space for snippets.',
      'Choose Format Document and open Problems to inspect compiler diagnostics.',
    ],
    limits:
      'The extension checks one file at a time. Assemble multi-file projects in Studio first.',
    docs: 'editors/vscode',
  },
  studio: {
    name: 'Arqon Studio',
    art: studio,
    alt: 'Arqon Studio showing an editable model with two studios',
    platform: 'Web · Offline HTML',
    target: 'Modern browser with WebGL 2',
    description: 'Explore projects in 3D, edit the source and review quantities in your browser.',
    test: 'Standalone HTML preview tested in Chromium. Check WebGL support on your device.',
    steps: [
      'Open Studio online or download the offline HTML below.',
      'Open the HTML in a browser with WebGL 2 enabled. Select an example or load a local .arq file.',
      'Choose DXF to preview a floor or open a drawing. Check layers and units before exporting. Save a copy before closing.',
    ],
    limits:
      'Online reference links require internet access. Check design and regulatory decisions with the responsible professional.',
    docs: 'studio',
  },
}
type Download = Entry & { release: string; local: boolean }
const host = document.getElementById('portal')!
const offline = location.protocol === 'file:'
const history = repo + '/releases'
const external = 'https://arqon.areabranca.pt/'
const packs = ['arqon', 'arqon-viewer', 'arqon-bridge', 'create-arqon']
let generation = 0
let catalogue: Promise<Download[]> | undefined
async function request(url: string) {
  const r = await fetch(url, {
    cache: 'no-store',
    credentials: 'omit',
    referrerPolicy: 'no-referrer',
    signal: AbortSignal.timeout(15000),
  })
  if (!r.ok) throw Error('Unavailable')
  return r.json()
}
function entries(m: Manifest, local: boolean) {
  return m.entries.map((e) => ({ ...e, release: m.release, local }))
}
async function releases() {
  try {
    const list = await request('https://api.github.com/repos/areabranca/arqon/releases?per_page=50')
    return list.flatMap((r: Parameters<typeof published>[0]) => {
      const m = published(r)
      return m ? entries(m, false) : []
    }) as Download[]
  } catch {
    return []
  }
}
async function mirror() {
  try {
    return entries(checked(await request('./downloads/manifest.json')), true)
  } catch {
    return []
  }
}
function display(a: Download) {
  return (
    a.version +
    ' · ' +
    (a.bytes > 1048576 ? (a.bytes / 1048576).toFixed(1) + ' MB' : Math.ceil(a.bytes / 1024) + ' KB')
  )
}
function renderDownloads(all: Download[], channel: string) {
  for (const id of products) {
    const dest = host.querySelector<HTMLElement>('[data-download="' + id + '"]')
    if (!dest) continue
    const list = all
      .filter((a) => a.id === id && a.channel === channel)
      .sort((a, b) => newest(a.release, b.release))
    const a = list[0]
    if (!a) {
      dest.innerHTML =
        '<span class="waiting">' +
        (channel === 'stable' ? 'No stable release yet' : 'No verified download available') +
        '</span>'
      continue
    }
    const link = (x: Download) => history + '/download/v' + x.release + '/' + x.file
    const label = 'Download ' + kinds[id].toUpperCase()
    const detail = dest.dataset.detail !== undefined
    const backup = list.find((b) => !b.local && b.release === a.release && b.sha256 === a.sha256)
    const old = list.filter((v, i) => i > 0 && !v.local && v.release !== a.release)
    dest.innerHTML =
      '<small>' +
      (detail ? a.channel + ' · ' : '') +
      display(a) +
      '</small><div class="obtain">' +
      (a.local
        ? '<button class="btn">' + label + ' ↓</button>'
        : '<a class="btn" href="' + link(a) + '">' + label + ' →</a>') +
      '</div><div role="status"></div>' +
      (detail
        ? '<div class="hash">SHA-256<code>' +
          a.sha256 +
          '</code></div><div class="related"><a href="' +
          repo +
          '/blob/' +
          (a.local && !backup ? 'main' : 'v' + a.release) +
          '/ROADMAP.md">Release notes →</a>' +
          (backup ? '<a href="' + link(backup) + '">GitHub mirror →</a>' : '') +
          '<a href="' +
          history +
          '">All releases →</a></div>' +
          old
            .map(
              (b) =>
                '<p><a href="' +
                link(b) +
                '">' +
                display(b) +
                ' →</a><code>' +
                b.sha256 +
                '</code></p>',
            )
            .join('')
        : '')
    bindDownload(dest, a)
  }
}
function bindDownload(dest: HTMLElement, a: Pick<Entry, 'file' | 'bytes' | 'sha256'>) {
  const button = dest.querySelector('button')
  if (button)
    button.onclick = async () => {
      button.disabled = true
      const status = dest.querySelector('[role=status]')!
      status.textContent = 'Checking SHA-256…'
      try {
        const response = await fetch('./downloads/' + a.file, {
          redirect: 'error',
          signal: AbortSignal.timeout(60000),
        })
        if (!response.ok) throw Error()
        const bytes = await response.arrayBuffer()
        await verify(a, bytes)
        const anchor = document.createElement('a')
        anchor.href = URL.createObjectURL(new Blob([bytes], { type: 'application/octet-stream' }))
        anchor.download = a.file
        anchor.click()
        setTimeout(() => URL.revokeObjectURL(anchor.href), 30000)
        status.textContent = 'SHA-256 verified'
      } catch {
        status.textContent = 'Download blocked. Could not verify this file. Check the release page.'
      } finally {
        button.disabled = false
      }
    }
}
async function developerKit(
  dest: HTMLElement,
  app: 'zwcad' | 'archicad' | 'revit' | 'blender' | 'codex' | 'bridge' | 'create',
) {
  if (offline) {
    dest.innerHTML =
      '<a href="' +
      external +
      '#extensions/' +
      (app === 'bridge' || app === 'create' ? 'packages' : app) +
      '">Get the kit online →</a>'
    return
  }
  try {
    const a = await request('./downloads/' + app + '.json')
    if (
      typeof a.version !== 'string' ||
      !versionPattern.test(a.version) ||
      a.file !==
        'arqon-' +
          app +
          (app === 'zwcad' || app === 'blender' || app === 'codex' || app === 'bridge' || app === 'create'
            ? '-'
            : '-source-') +
          a.version +
          '.zip' ||
      !Number.isSafeInteger(a.bytes) ||
      a.bytes <= 0 ||
      typeof a.sha256 !== 'string' ||
      !/^[a-f0-9]{64}$/.test(a.sha256)
    )
      throw Error()
    const card = dest.hasAttribute('data-kit')
    const label =
      app === 'zwcad' || app === 'blender' || app === 'codex' || app === 'bridge' || app === 'create'
        ? 'Download ZIP'
        : 'Download source'
    dest.innerHTML =
      '<small></small><div class="obtain"><button class="btn">' +
      label +
      ' ↓</button></div><div role="status"></div>' +
      (card ? '' : '<div class="hash">SHA-256<code></code></div>')
    dest.querySelector('small')!.textContent = a.version + ' · ' + Math.ceil(a.bytes / 1024) + ' KB'
    if (!card) dest.querySelector('code')!.textContent = a.sha256
    bindDownload(dest, a)
  } catch {
    dest.textContent = 'Download unavailable. See the guide for details.'
  }
}
async function packages() {
  await Promise.all(
    packs.map(async (name) => {
      const slot = host.querySelector<HTMLElement>('[data-pkg="' + name + '"]')!
      const full = '@areabranca/' + name
      try {
        const p = await request('https://registry.npmjs.org/@areabranca%2f' + name + '/rc')
        if (
          p.name !== full ||
          !versionPattern.test(p.version) ||
          p.deprecated ||
          !p.dist?.integrity ||
          p.dist.tarball !==
            'https://registry.npmjs.org/' + full + '/-/' + name + '-' + p.version + '.tgz'
        )
          throw Error()
        const command =
          name === 'create-arqon'
            ? 'npm create @areabranca/arqon@' + p.version + ' my-house -- --template react'
            : 'npm install --save-exact ' + full + '@' + p.version
        slot.innerHTML =
          '<a href="https://www.npmjs.com/package/' +
          full +
          '/v/' +
          p.version +
          '">rc · ' +
          p.version +
          ' →</a><code></code>'
        slot.querySelector('code')!.textContent = command
      } catch {
        slot.textContent = 'No verified rc version available'
      }
    }),
  )
}
export function portal(tab: string = '') {
  const epoch = ++generation
  const detail = products.find((id) => id === tab)
  const isPackages = tab === 'packages'
  const channel = tab === 'stable' ? 'stable' : 'experimental'
  const top = '<a href="#extensions">← All extensions</a>'
  const tabs =
    '<div class="switcher">' +
    [
      ['', 'Experimental'],
      ['stable', 'Stable'],
      ['packages', 'Developer packages'],
    ]
      .map(
        ([key, title]) =>
          '<a ' +
          (tab === key ? 'aria-current="page"' : '') +
          ' href="#extensions' +
          (key ? '/' + key : '') +
          '">' +
          title +
          '</a>',
      )
      .join('') +
    '</div>'
  const heading =
    '<div class="intro"><div><h1>Extensions & downloads</h1><p>Work with Arqon in your design tools, editor or browser.</p></div><a href="' +
    history +
    '">Release history →</a></div>'
  if (tab === 'codex') {
    host.innerHTML =
      top +
      `
    <div class="detail"><div><small>Experimental · Codex CLI · Node.js 22.12+</small>
    <h1>Arqon for Codex</h1>
    <p><a href="./render.html">Configure a render and compare views →</a> Choose floors, camera, resolution, furniture and lighting for the local renderer.</p>
    <p>Render single-file PNG previews, analyse multiple .arq files and compare alternatives using eight MCP tools. Nine workflows cover architecture, engineering coordination, interiors, Portuguese planning, quantities and BIM exchange.</p>
    <div class="get" id="codexKit">Checking availability…</div>
    </div><div><h2>Install the local marketplace</h2>
    <p>Extract the entire ZIP including .agents. Keep the folder and run these commands inside it.</p>
    <pre>codex plugin marketplace add .
codex plugin add arqon@areabranca
codex mcp list</pre>
    <p>Start a new session. Try asking Codex to propose a 6 m width for Ground.East in the included components.arq sample.</p>
    <p>Try the five-file team example. Studio proposals require a single file. Codex may send source text to its provider. Use authorized files and review changes in Studio.</p>
    <a href="${repo}/blob/main/docs/codex.md">Read the guide →</a></div></div>`
    void developerKit(host.querySelector<HTMLElement>('#codexKit')!, 'codex')
    return
  }
  if (tab === 'blender') {
    host.innerHTML =
      top +
      `
    <div class="detail"><div><small>Experimental · Blender 4.3+ · Node.js 22.12+</small>
    <h1>Arqon for Blender</h1>
    <p>Import .arq or Bridge JSON as editable meshes. Inspect floors, wall openings and structural elements, then export supported object transforms.</p>
    <div class="get" id="blenderKit">Checking availability…</div>
    </div><div><img class="pavilion" src="${blender}" alt="Pavilion rendered in Cycles with a cantilevered slab and framed windows">
    <p>Pavilion · Cycles render · <a download="Pavilion.arq" href="data:text/plain;charset=utf-8,${encodeURIComponent(pavilion)}">Download sample .arq ↓</a></p></div></div>
    <div class="guide"><div><h2>Installation</h2><ol>
    <li>Install Node.js 22.12 or later. Keep the extension ZIP intact.</li>
    <li>In Blender open Edit → Preferences → Add-ons → Install from Disk. Select the ZIP and enable Arqon for Blender.</li>
    <li>If needed, set the Node.js executable in the add-on preferences.</li>
    <li>Use File → Import → Arqon to open Pavilion. Select a mesh and use N → Arqon to inspect its ID and floor.</li>
    </ol></div><div><h2>Before exporting</h2>
    <p>Keep the original file. Export creates a new geometry projection of the active object's project. Move doors and windows with their walls. Arbitrary mesh edits, modifiers and unsupported joins can block export.</p>
    <p>Tested in Blender 4.3.2 background mode on Linux. Desktop testing is pending.</p>
    <a href="${repo}/tree/main/extensions/blender">Documentation →</a></div></div>`
    void developerKit(host.querySelector<HTMLElement>('#blenderKit')!, 'blender')
    return
  }
  if (tab === 'zwcad') {
    host.innerHTML = top + `
    <div class="guide"><div><small>Windows · Experimental</small>
    <h1>Arqon for ZWCAD 2024 Standard</h1>
    <p>Load Arqon.lsp with APPLOAD in a clean model-space drawing. Run ARQONIMPORT and select demo.aqp. Native desktop validation is pending.</p>
    <div class="get" id="zwKit">Checking availability…</div>
    <p><a href="${repo}/tree/main/extensions/zwcad">Setup and acceptance checklist →</a></p></div>
    <div><h2>Review a selection with Codex</h2>
    <p>Try the offline demo in PowerShell with Node.js 22.12+ and Codex CLI. Run this from the extracted kit.</p>
    <pre><code>codex mcp add zwcad-demo -- node (Resolve-Path .\\mcp.mjs).Path --demo</code></pre>
    <p>For a real drawing use ARQONLIVE and the setup in the README. Only pinned entities are shared. Manual refresh is the default. Automatic refresh depends on command events. Stop sharing with ARQONSTOP.</p>
    <h2>Review changes across applications</h2>
    <p>Try DXF → Sync → Demo in Studio. Compare the shared baseline with two revisions, resolve the wall conflict and inspect the compiled result. The kit includes a local example. Native rectangle updates are experimental and require confirmation in ZWCAD.</p>
    <h2>Architectural drawings</h2>
    <p>In Studio choose DXF → Drawings. Review plans, sections and elevations. Export a scaled PDF or SVG, or continue in ZWCAD with a full-size DXF in mm.</p>
    <h2>2D → BIM</h2>
    <p>Ask Codex to run zwcad_infer on the current revision. Review the handles, proposed walls, rooms, openings and heights before zwcad_bim_preview. To inspect geometry visually, open the exported DXF in Studio, choose 2D → BIM and preview your selection in 3D.</p>
    <p><a href="${repo}/blob/main/examples/conversion.dxf">Example drawing on GitHub →</a></p>
    <h2>Offline exchange</h2>
    <pre><code>node exchange.mjs review demo.aqs review
node exchange.mjs bridge demo.aqs draft settings.json</code></pre>
    <p>Only explicitly classified rectangular walls and rooms become draft elements. Review the result in Studio.</p></div></div>`
    void developerKit(host.querySelector<HTMLElement>('#zwKit')!, 'zwcad')
    return
  }
  if (tab === 'revit') {
    host.innerHTML =
      top +
      `
    <div class="guide"><div><small>Windows x64 · Developer preview</small>
    <h1>Arqon for Revit 2027</h1>
    <p>Exchange a single level with straight walls, a rectangular slab and hosted doors and windows. Review changes by Revit UniqueId.</p>
    <p><strong>Source and offline converter.</strong> The ZIP contains no compiled DLL. Native testing in Revit is pending.</p>
    <div class="get" id="rvKit">Checking availability…</div>
    <p><a href="${repo}/tree/main/extensions/revit">Source and Windows setup →</a></p></div>
    <div><h2>Try a level</h2><p>Extract the kit. With Node.js 22.12 or later run these commands in its folder.</p>
    <pre><code>node exchange.mjs level demo.arq input.json Ground
node exchange.mjs source input.json review.arq</code></pre>
    <p>Inspect review.arq in Studio. The sample includes a slab, a wall, a door and a window.</p>
    <h2>Test in Revit</h2><p>Build with the .NET 10 SDK and local Revit 2027 references. Use the README checklist on a disposable project. Import creates new elements.</p></div></div>`
    void developerKit(host.querySelector<HTMLElement>('#rvKit')!, 'revit')
    return
  }
  if (tab === 'archicad') {
    host.innerHTML =
      top +
      `
   <div class="guide"><div><small>Windows x64 · Developer preview</small>
   <h1>Arqon for Archicad 30</h1>
   <p>Import native composite walls from a single storey or exchange basic walls via Bridge JSON.</p>
   <p><strong>Source code and offline converter only.</strong> The ZIP does not contain an installable .apx. Windows testing is pending.</p>
   <p>Inspect selections and flag possible overlaps with local MCP. Wall previews and manual height review require the native add-on. Simulator tested.</p><div class="get" id="acKit">Checking availability…</div>
   <p><a href="${repo}/tree/main/extensions/archicad">Source and Windows build guide →</a></p></div>
   <div><h2>Try the converter</h2><p>Extract the ZIP and open a terminal in its folder. Use Node.js 22.12 or later.</p>
   <pre><code>node exchange.mjs walls demo.arq input.json Ground
node exchange.mjs source input.json review.arq</code></pre>
   <p>Open review.arq in Studio to inspect the two walls. No Archicad installation is needed for this example.</p>
   <h2>Composite walls</h2>
   <pre><code>node assemblies.mjs assemblies.arq plan.json Ground mapping.json</code></pre>
   <p>Match mapping.json to your template. Review five walls and two composites in plan.json. The add-on asks separately before creating permanent attributes. Undo removes walls only. This step creates solid hosts.</p>
   <h2>Doors and windows</h2>
   <pre><code>node assemblies.mjs openings.arq hosts.json Ground mapping.json --defer-openings</code></pre>
   <p>Import hosts.json once in a saved local copy. Save the wall receipt as walls-created.json and capture the door and window defaults as defaults.json.</p>
   <pre><code>node openings.mjs openings.arq walls-created.json mapping.json defaults.json openings.json</code></pre>
   <p>Review the four openings before importing. Current single-leaf library defaults control frames. <a href="${repo}/tree/main/extensions/archicad#native-doors-and-windows">Desktop checklist →</a></p>
   <h2>Slabs, roofs and zones</h2>
   <pre><code>node surfaces.mjs surfaces.arq plan.json Ground</code></pre>
   <p>Review a slab with a 4 m² opening, four roof planes and two manual zones. Import once in a saved local copy. <a href="${repo}/tree/main/extensions/archicad#native-slabs-roofs-and-zones">Check areas and Undo →</a></p>
   <h2>Parametric GDL screens</h2>
   <pre><code>node gdl.mjs slats.arq screens.json Ground slats-map.json</code></pre>
   <p>Map two template surfaces and review 40 slats grouped into two editable objects. The Windows add-on installs the library part separately. Undo removes placements only. <a href="${repo}/tree/main/extensions/archicad#parametric-gdl-slat-screens">Test spacing and rotation →</a></p>
   <h2>Start from an office template</h2>
   <pre><code>node simulate-project.mjs .</code></pre>
   <p>Map a local Leg-Up export and simulate two revisions. In Archicad, compare wall GUIDs, directed axes and composite layers before import, after import and after Undo. <a href="${repo}/tree/main/extensions/archicad#leg-up-and-areabranca-templates">Set up a disposable copy →</a></p>
   <h2>Review a door or window</h2>
   <pre><code>node sync.mjs 19723 openings.arq created.json</code></pre>
   <p>Select one imported opening. Compare the original receipt with the source and Archicad before exporting a proposal. <a href="${repo}/tree/main/extensions/archicad#bidirectional-opening-synchronization">Resolve conflicts and configure MCP →</a></p>
   <h2>Windows pilot</h2>
   <p>Download the development artifact from a successful <a href="${repo}/actions/workflows/archicad.yml">Windows build</a>. Load the matching APX in Archicad 30 Demo and check the instance port.</p>
   <pre><code>node pilot.mjs 19723 connection.json</code></pre>
   <p>Follow the <a href="${repo}/tree/main/extensions/archicad#windows-pilot">two-wall test</a> in a disposable project. Test Undo and record UI pauses separately.</p>
   <h2>Build the add-on</h2><p>Follow README.md with Visual Studio 2022 and the Archicad 30.3000 DevKit. Test in a disposable project.</p></div></div>`
    void developerKit(host.querySelector<HTMLElement>('#acKit')!, 'archicad')
    return
  }
  const footer =
    '<div class="road"><span>See upcoming integrations and release plans.</span><a href="' +
    repo +
    '/blob/main/ROADMAP.md">View roadmap →</a></div>'
  if (isPackages) {
    host.innerHTML =
      heading +
      tabs +
      '<p>Install commands appear after npm confirms the rc version. Match core and viewer versions.</p>' +
      packs
        .map(
          (n) =>
            '<div class="pkg"><strong>@areabranca/' +
            n +
            '</strong><div data-pkg="' +
            n +
            '">Checking npm…</div></div>',
        )
        .join('') +
      `<section class="pkg"><strong>create-arqon · Starter kit</strong><div><p>Start with Vite, React, Node.js, a team project, Bridge or Codex. Includes the generator and setup guide for Node.js 22.12+.</p><div id="createKit" class="get">Checking availability…</div><a href="${repo}/tree/main/packages/create-arqon">Starter guide →</a></div></section>` +
      `<section class="pkg"><strong>Arqon Bridge · Offline kit</strong><div><p>Compare scoped revisions from SketchUp, Revit, Archicad and Blender. Includes the CLI package and review examples. Node.js 22.12+.</p><div id="bridgeKit" class="get">Checking availability…</div><a href="${repo}/tree/main/packages/bridge">Review guide →</a></div></section>` +
      '<p><a href="#api">TypeScript API →</a> · <a href="#integrations">Integration guide →</a></p>'
    void developerKit(host.querySelector<HTMLElement>('#createKit')!, 'create')
    void developerKit(host.querySelector<HTMLElement>('#bridgeKit')!, 'bridge')
    if (!offline) void packages()
    else
      host
        .querySelectorAll('[data-pkg]')
        .forEach(
          (x) =>
            (x.innerHTML = '<a href="' + external + '#extensions/packages">Check online →</a>'),
        )
    return
  }
  const button = (id: Product) =>
    '<div class="get" data-download="' +
    id +
    '" ' +
    (detail ? 'data-detail' : '') +
    '>' +
    (offline
      ? '<a href="' + external + '#extensions/' + id + '">View online downloads →</a>'
      : 'Checking releases…') +
    '</div>'
  const image = (id: Product) =>
    '<div class="shot ' + id + '"><img src="' + info[id].art + '" alt="' + info[id].alt + '"></div>'
  if (detail) {
    const item = info[detail]
    host.innerHTML =
      top +
      '<div class="detail"><div><h1>' +
      item.name +
      '</h1><p>' +
      item.description +
      '</p><h3>' +
      item.target +
      '</h3><small>' +
      item.platform +
      '</small><p>' +
      item.test +
      '</p>' +
      button(detail) +
      '</div>' +
      image(detail) +
      '</div><div class="guide"><div><h2>Installation</h2><ol>' +
      item.steps.map((step) => '<li>' + step + '</li>').join('') +
      '</ol></div><div><h2>Limitations</h2><p>' +
      item.limits +
      '</p><p><a href="' +
      repo +
      '/tree/main/' +
      item.docs +
      '">Full documentation →</a></p></div></div>'
  } else {
    type App = keyof typeof icons
    const card = (id: App) => {
      const item = { ...info, ...kits }[id]
      const guide =
        id === 'archicad' || id === 'revit'
          ? 'Build guide'
          : id === 'studio'
            ? 'Quick start'
            : 'Install guide'
      const get =
        id in kits
          ? `<div class="get" data-kit="${id}">Checking releases…</div>`
          : button(id as Product)
      return `<section class="product" aria-label="${item.name}"><div class="body">
        <a class="app-name" href="#extensions/${id}"><span class="glyph ${id}">${createElement(icons[id]).outerHTML}</span><div><h2>${item.name}</h2><small>${item.platform}</small></div></a>
        <p>${item.description}</p>${get}
        <div class="app-links"><a href="#extensions/${id}">${guide} →</a>${id === 'studio' ? '<a href="https://arqon-studio.areabranca.pt/">Open Studio ↗</a>' : ''}</div>
        </div></section>`
    }
    const group = (title: string, ids: App[]) =>
      `<section class="app-group"><h3>${title}</h3><div class="catalogue">${ids.map(card).join('')}</div></section>`
    host.innerHTML =
      heading +
      tabs +
      (channel === 'experimental'
        ? group('Design & visualisation', ['sketchup', 'blender', 'studio', 'zwcad']) +
          group('Editors & AI', ['vscode', 'codex']) +
          group('Developer kits · Build required', ['archicad', 'revit'])
        : group('Stable releases', products)) +
      footer
    for (const id of Object.keys(kits) as (keyof typeof kits)[]) {
      const slot = host.querySelector<HTMLElement>('[data-kit="' + id + '"]')
      if (slot) void developerKit(slot, id)
    }
  }
  if (offline) return
  const local = mirror()
  catalogue ??= releases()
  void local.then((rows) => {
    if (epoch === generation && rows.length) renderDownloads(rows, channel)
  })
  void Promise.all([local, catalogue]).then(([rows, remote]) => {
    if (epoch === generation && (!rows.length || remote.length))
      renderDownloads([...rows, ...remote], channel)
  })
}
