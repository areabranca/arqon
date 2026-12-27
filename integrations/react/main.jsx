import React, { useEffect, useRef } from 'react'
import { createRoot } from 'react-dom/client'
import { createViewer } from '@areabranca/arqon-viewer'
import { model } from '../example.arq'

function Building({ model }) {
  const host = useRef(null)
  useEffect(() => {
    const viewer = createViewer(host.current, model)
    return () => viewer.dispose()
  }, [model])
  return <section ref={host} style={{ height: '100%' }} />
}

createRoot(document.querySelector('main')).render(<Building model={model} />)
