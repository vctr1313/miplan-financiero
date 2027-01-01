import React from 'react'
import { useView } from '../lib/ui'
import Dashboard from './Dashboard'
import VistaPersonalizada1 from './VistaPersonalizada1'

// The Resumen tab: the classic dashboard, or "Vista personalizada 1"
// when it's picked in Ajustes → Apariencia → Vista del Resumen.
export default function Home() {
  return useView() === 'custom1' ? <VistaPersonalizada1 /> : <Dashboard />
}
