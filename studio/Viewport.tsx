import { memo, type RefObject } from 'react'
import { Scan, Box, Layers3, Scissors, House, TableProperties, Sun } from 'lucide-react'
import shell from '../web/index.html?raw'

const report = shell.slice(shell.indexOf('<dialog'), shell.indexOf('</dialog>') + 9)
export const Viewport = memo(function Viewport({
  host,
}: {
  host: RefObject<HTMLDivElement | null>
}) {
  return (
    <div className="view" ref={host}>
      <div className="viewerbar">
        <div className="caption">
          <Box />
          Viewport
        </div>
        <select id="level" aria-label="Floor" />
        <button id="takeoff">
          <TableProperties />
          Takeoff
        </button>
      </div>
      <div className="stage">
        <canvas aria-label="Interactive building model" />
        <div className="toptools">
          <button id="plan">Floor plan</button>
          <button id="fit" title="Fit model" aria-label="Fit model">
            <Scan />
          </button>
        </div>
        <div className="options">
          <label title="Cutaway">
            <input type="checkbox" id="cut" />
            <Scissors />
            Cutaway
          </label>
          <label title="Show roof">
            <input type="checkbox" id="roof" />
            <House />
            Roof
          </label>
          <label title="Ceilings">
            <input type="checkbox" id="ceiling" />
            <Sun />
            Ceilings
          </label>
          <button id="explode">
            <Layers3 />
            Explode
          </button>
          <button id="ghost">Transparent</button>
          <button id="site">Above ground</button>
        </div>
        <div className="orbithelp">Drag to orbit · Scroll to zoom · Right-drag to pan</div>
      </div>
      <div className="viewbottom">
        <output />
        <span>m / m²</span>
      </div>
      <div hidden>
        <textarea />
        <footer />
        <b />
        <div id="info" />
        <button id="reset" />
        <button id="save" />
        <button id="open" />
        <input type="file" id="file" />
      </div>
      <div dangerouslySetInnerHTML={{ __html: report }} />
    </div>
  )
})
