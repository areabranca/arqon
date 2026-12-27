// Exercise the tarball from outside the repository so imports cannot
// accidentally resolve to source files or the project's devDependencies.
import { execFileSync, spawnSync } from 'node:child_process'
import { lstatSync, readdirSync, mkdtempSync, writeFileSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve, sep } from 'node:path'
import { createRequire } from 'node:module'

const temp = mkdtempSync(join(tmpdir(), 'arqon-consumer-'))
try {
  const file = process.argv[2]
  if (!file) throw new Error('Provide an npm tarball')
  writeFileSync(join(temp, 'package.json'), JSON.stringify({ private: true, type: 'module' }))
  execFileSync(
    'npm',
    [
      'install',
      '--package-lock-only',
      '--ignore-scripts',
      '--prefer-offline',
      '--no-fund',
      '--no-audit',
      resolve(file),
    ],
    { cwd: temp, stdio: 'inherit' },
  )
  execFileSync('npm', ['audit', '--include=dev', '--audit-level=high'], {
    cwd: temp,
    stdio: 'inherit',
  })
  execFileSync('npm', ['ci', '--ignore-scripts', '--prefer-offline', '--no-fund'], {
    cwd: temp,
    stdio: 'inherit',
  })
  const installed = join(temp, 'node_modules/@areabranca/arqon')
  const manifest = JSON.parse(readFileSync(join(installed, 'package.json'), 'utf8'))
  for (const folder of ['examples', 'validation']) {
    for (const file of readdirSync(join(installed, folder), {
      recursive: true,
      encoding: 'utf8',
    })) {
      if (lstatSync(join(installed, folder, file)).isDirectory()) continue
      const path = folder + '/' + file.split(sep).join('/')
      if (!manifest.files.includes(path)) throw Error('Unexpected packaged evidence file: ' + path)
    }
  }
  const check = spawnSync(
    process.execPath,
    [
      'dist/sdk/readiness-cli.js',
      'examples/field.arq',
      '--boundary',
      'examples/field.dxf',
      '--controls',
      'examples/survey-controls.geojson',
      '--zones',
      'examples/feira-crus-2015.geojson',
      '--assessment',
      'examples/field.gis.json',
    ],
    { cwd: installed, encoding: 'utf8' },
  )
  if (check.status !== 2) throw Error('Packaged public case must remain blocked. ' + check.stderr)
  const gate = JSON.parse(check.stdout)
  if (
    gate.status !== 'blocked' ||
    gate.comparison?.agreed !== 37 ||
    gate.checks
      .filter((c: { ok: boolean }) => c.ok)
      .map((c: { id: string }) => c.id)
      .join(',') !== 'originals,replay,comparison'
  )
    throw Error('Packaged public evidence regression')
  const types = readFileSync('tests/public.types.ts', 'utf8').replaceAll(
    '../sdk/index.js',
    '@areabranca/arqon',
  )
  const smoke = `
 import {inspectProject,assignOwner,compareTeam,placeInstance} from '@areabranca/arqon'
 const pilot={entry:'Main.arq',files:{'Main.arq':'building Pilot {\\nimport "Kit.arq" with (w=3 m)\\nfloor F { height 3 m\\nimport "Rooms.arq"\\n}}','Kit.arq':'// @param w length\\ncomponent Kit { size ($w,3 m) }','Rooms.arq':'instance Lab of Kit { at (0 m,0 m) }'}}
 const updated=assignOwner(placeInstance(pilot,{file:'Rooms.arq',component:'Kit',name:'Lab2',xMm:5000,yMm:0}),'F.Lab2','Demo')
 const impact=compareTeam(await inspectProject(pilot),await inspectProject(updated))
 if(!impact.changes.some(c=>c.after?.owner==='Demo'))throw Error('Packaged team workflow')
 import {coordinateProject,previewProjectChanges,reconcileAdjacent} from '@areabranca/arqon'
 if(!(await coordinateProject(updated)).revision||typeof previewProjectChanges!=='function'||typeof reconcileAdjacent!=='function')throw Error('Packaged coordination workflow')
 import {compileProject,defaultStudy,solarStudy,columnStress} from '@areabranca/arqon'
 const assembled=compileProject({entry:'main.arq',files:{'main.arq':'building Pilot {\\nimport "Floor.arq"\\n}','Floor.arq':'floor F { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } }'}})
 if(!assembled.result.success||columnStress(assembled.result.model,{}).length||!Number.isFinite(solarStudy(defaultStudy()).elevation))throw Error('Study API')
 import {referenceDraft,readReference,alignXY,proposeBatch,resolveIFC,proposeClearance,reconcileStorey} from '@areabranca/arqon'
 if(alignXY(10,20,{x:20,y:10,z:0,rotation:90}).join()!=='0,20'||![proposeBatch,resolveIFC,proposeClearance,reconcileStorey].every(f=>typeof f==='function'))throw Error('IFC resolution API')
 if(readReference(referenceDraft([{id:'storey',name:'Level',elevationMm:0}]))!==null)throw Error('IFC draft')
 import {checkSource as inspect,pinLanguage,versions as contractVersions} from '@areabranca/arqon'
 if(contractVersions.language!==1||!(await inspect(await pinLanguage('building B { floor A { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } } }'))).declared)throw Error('Packaged language checks failed')
 import {checkReadiness} from '@areabranca/arqon/readiness'
 if(typeof checkReadiness!=='function')throw Error('Missing readiness API')
 import {compareAssessment} from '@areabranca/arqon/validation'
 if(typeof compareAssessment!=='function')throw Error('Validation package failed')
 import {fieldReview,readDXF} from '@areabranca/arqon/field'
 if(typeof readDXF!=='function'||(await fieldReview('')).status!=='blocked')throw Error('Field package failed')
 import {reconcileEnvelope} from '@areabranca/arqon/envelope'
 const explicit=compile(${JSON.stringify(readFileSync('examples/envelope.arq','utf8'))})
 if(!explicit.success||!reconcileEnvelope(explicit.model).balanced||reconcileEnvelope(explicit.model).grossM2!==86.625)throw Error('Packaged envelope failed')
 import {proposeIFC,authoredIds} from '@areabranca/arqon'
 if(typeof proposeIFC!=='function'||authoredIds(explicit.model).size)throw Error('Missing selective IFC authoring')
 import {readSurvey} from '@areabranca/arqon/survey'
 if(readSurvey('')!==null)throw Error('Survey import failed')
 import {toPT} from '@areabranca/arqon/geography'
 if(Math.abs(toPT([-8.55,40.93])[0]+35112.38445)>0.001)throw Error('Packaged PT-TM06 conversion failed')
 import {feiraPack,feiraZones,readPDM} from '@areabranca/arqon/rules/pt/feira'
 import {planningReport} from '@areabranca/arqon/planning'
 import {portugalReport} from '@areabranca/arqon/rules/pt'
 import {isModel,isResult} from '@areabranca/arqon/validate'
 import {centimeters} from '@areabranca/arqon/units'
 const studios=Arqon.project('building B { component Pod { size (4 m,3 m) } floor F { height 3 m instance A of Pod { at (0 m,0 m) width 5 m } } }')
 if(studios.getRoom('F.A')?.area!==15)throw Error('Component expansion failed')
 const p=Arqon.project('building Example { floor Test { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } } }')
 if(multiply(p.measure('floorArea'),centimeters(50)).value!==3 || p.getRoom('Test.Lab')?.area!==6)throw Error('Unexpected packaged project')
 const sample=compile('building Example { floor Test { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } } }')
 if(!sample.success || sample.model.floors[0]?.rooms[0]?.area!==6)throw Error('Unexpected packaged result')
 const edited=Arqon.proposeRoomEdit('building Example { floor Test { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } } }','Test.Lab',{width:4})
 if(edited.model.floors[0]?.rooms[0]?.area!==12) throw Error('Packaged edit failed')
 const src="building B { floor F { height 3 m room Lab { at (0 m,0 m) size (2 m,3 m) } } }"
 const review=await Arqon.reviewChanges(src,{revision:await Arqon.revision(src),operations:[{kind:"room",target:"F.Lab",changes:{width:4}}]})
 if(!review.success||review.quantities[0]?.delta!==6)throw Error("Packaged review failed")
 if(!sample.success||!(await Arqon.exportIFC(sample.model)).includes("IFCSPACE("))throw Error("Packaged IFC failed")
 if(Arqon.findClashes(sample.model).length)throw Error("Unexpected clashes in packaged model")
 if(readPDM('// @pdm '+JSON.stringify({pack:feiraPack.id,zone:'BD'}))?.zone!=='BD'||feiraZones.BD.far!==0.7)throw Error('Packaged PDM failed')
 const site=await planningReport(src+'\\n// @parcel '+JSON.stringify({reference:'Test',boundary:[[-1,-1],[4,-1],[4,4],[-1,4]],setbacks:[0,0,0,0],heightM:3,storeys:1,far:1,coveragePct:90,sealedPct:95,surfaces:[]}),compile)
 if(site.areaM2!==25 || site.edges.length!==4)throw Error('Packaged planning report failed')
 const pt = await portugalReport(src,compile)
 if(!pt.professionalReviewRequired||!pt.summary.missing)throw Error('Packaged PT report failed')
 const external:unknown = JSON.parse(JSON.stringify(sample))
 if(!isResult(external) || !external.success) throw Error('Invalid result guard')
 const imported:unknown = external.model
 if(!isModel(imported) || imported.version!==4 || isModel({...imported, version:3}))throw Error('Invalid model guard')
 `
  writeFileSync(join(temp, 'check.ts'), types + smoke)
  const tsc = createRequire(import.meta.url).resolve('typescript/bin/tsc')
  execFileSync(
    process.execPath,
    [
      tsc,
      '--strict',
      '--noUncheckedIndexedAccess',
      '--exactOptionalPropertyTypes',
      '--module',
      'NodeNext',
      '--target',
      'ES2022',
      '--lib',
      'ES2022',
      'check.ts',
    ],
    { cwd: temp, stdio: 'inherit' },
  )
  execFileSync(process.execPath, ['check.js'], { cwd: temp, stdio: 'inherit' })
  console.log('Packaged types and runtime passed')
} finally {
  rmSync(temp, { recursive: true, force: true })
}
