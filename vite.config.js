import { defineConfig } from 'vite';

// Relative Pfade, damit der Build auch in einem Unterordner läuft
// (GitHub Pages liefert unter /coepenick/ aus).
export default defineConfig({ base: './' });
