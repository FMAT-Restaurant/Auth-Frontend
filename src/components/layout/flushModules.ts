import type { NavModuleId } from './Sidebar';

/**
 * Módulos federados que ocupan todo el área de contenido (sin el padding de las
 * vistas propias). OBS-M-08: faltaba "cocina", así que el KDS quedaba con márgenes.
 */
export const FLUSH_MODULES: readonly NavModuleId[] = [
  'sala',
  'menu',
  'inventario',
  'ordenes',
  'cocina',
  'caja',
];
