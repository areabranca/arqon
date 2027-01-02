import { memo, type RefObject } from 'react'
import { Scan, Box, Layers3, Scissors, House, TableProperties, Sun, Grid2X2 } from 'lucide-react'
import shell from '../web/index.html?raw'
import { t } from '../web/locale'

const report = shell.slice(shell.indexOf('<dialog'), shell.indexOf('</dialog>') + 9)
export const Viewport = memo(function Viewport({
  host,
  children,
}: {
  children?: React.ReactNode
  host: RefObject<HTMLDivElement | null>
}) {
  return (
    <div className="view" ref={host}>
      <div className="viewerbar">
        <div className="caption">
          <Box />
          {t('Viewport', 'Vista')}
        </div>
        {children}
        <select id="level" aria-label={t('Floor', 'Piso')} />
        <button id="takeoff">
          <TableProperties />
          {t('Takeoff', 'Medições')}
        </button>
      </div>
      <div className="stage">
        <canvas aria-label={t('Interactive building model', 'Modelo interativo do edifício')} />
        <div className="toptools">
          <button id="plan">{t('Floor plan', 'Planta')}</button>
          <label className="plan-height" hidden>
            {t('Cut', 'Corte')}
            <input
              id="plan-height"
              type="number"
              step="0.001"
              min="0.001"
              onKeyDown={(e) => {
                if (e.key === 'Enter') e.currentTarget.blur()
              }}
              aria-label={t('Plan cut height (m)', 'Altura de corte da planta (m)')}
              title={t('Height above this floor', 'Altura acima deste piso')}
            />
            m
          </label>
          <button
            id="fit"
            title={t('Fit model', 'Enquadrar modelo')}
            aria-label={t('Fit model', 'Enquadrar modelo')}
          >
            <Scan />
          </button>
        </div>
        <div className="options">
          <label className="joint-switch" title={t('Show tile joints in 3D','Mostrar juntas da paginação em 3D')}>
            <input type="checkbox" id="tile-joints" defaultChecked />
            <Grid2X2/>
            {t('Joints','Juntas')}
          </label>
          <label title={t('Cutaway', 'Corte')}>
            <input type="checkbox" id="cut" />
            <Scissors />
            {t('Cutaway', 'Corte')}
          </label>
          <label title={t('Show roof', 'Mostrar cobertura')}>
            <input type="checkbox" id="roof" />
            <House />
            {t('Roof', 'Cobertura')}
          </label>
          <label title={t('Ceilings', 'Tetos')}>
            <input type="checkbox" id="ceiling" />
            <Sun />
            {t('Ceilings', 'Tetos')}
          </label>
          <button id="explode">
            <Layers3 />
            {t('Explode', 'Explodir')}
          </button>
          <button id="ghost">{t('Transparent', 'Transparente')}</button>
          <button id="site">{t('Above ground', 'Acima do solo')}</button>
        </div>
        <div className="orbithelp">
          {t(
            'Drag to orbit · Scroll to zoom · Right-drag to pan',
            'Arraste para orbitar · Roda para ampliar · Arraste com o botão direito para deslocar',
          )}
        </div>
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
