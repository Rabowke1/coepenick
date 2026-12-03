// Bildzeichen als Strichzeichnungen im Stil eines Holzschnitts (24 × 24).
const PATHS: Record<string, string> = {
  kiefernholz:
    '<path d="M3 15c0-2 1-3.5 2.5-3.5h11v7h-11C4 18.5 3 17 3 15z" class="f"/><ellipse cx="16.5" cy="15" rx="2.6" ry="3.5"/><path d="M6.5 14h5M7 16.5h3.5"/><path d="M7.5 9l3-5.5 3 5.5z" class="f"/>',
  eichenholz:
    '<path d="M3 15c0-2 1-3.5 2.5-3.5h11v7h-11C4 18.5 3 17 3 15z" class="f"/><ellipse cx="16.5" cy="15" rx="2.6" ry="3.5"/><ellipse cx="16.5" cy="15" rx="1" ry="1.5"/><path d="M6.5 14h5M7 16.5h3.5"/><path d="M8 7.5c0-2 1.2-3.5 2.6-3.5s2.6 1.5 2.6 3.5c0 1.3-1.2 2.2-2.6 2.2S8 8.800 8 7.500z" class="f"/><path d="M7.600 6.500h6"/>',
  eisenbeschlag:
    '<path d="M2.500 9h12l7 3-7 3h-12z" class="f"/><circle cx="6" cy="12" r=".9"/><circle cx="10.500" cy="12" r=".9"/><circle cx="15" cy="12" r=".9"/>',
  bretter:
    '<path d="M3 8.500l11-3 7 2-11 3z" class="f"/><path d="M3 12.500l11-3 7 2-11 3z" class="f"/><path d="M3 16.500l11-3 7 2-11 3z" class="f"/>',
  schemel: '<path d="M5 8.500h14V11H5z" class="f"/><path d="M7 11L5.500 20M17 11l1.500 9M12 11v9M6.500 16h11"/>',
  tisch: '<path d="M2.500 7.500h19V10h-19z" class="f"/><path d="M5 10v10M19 10v10M5 14h14"/>',
  truhe:
    '<path d="M3.500 11h17v8.500h-17z" class="f"/><path d="M3.500 11c0-3 2-5 4-5h9c2 0 4 2 4 5"/><path d="M7.500 6.200V19.500M16.500 6.200v13.300"/><path d="M10.800 11h2.400v3.200h-2.400z"/>',
  schrank:
    '<path d="M5 3.500h14v16.500H5z" class="f"/><path d="M12 3.500V20M3.800 20h16.400M4 3.500h16M6.500 20v1.800M17.500 20v1.800"/><circle cx="10.300" cy="12" r=".7"/><circle cx="13.700" cy="12" r=".7"/>',
  muenze: '<circle cx="12" cy="12" r="8.500" class="f"/><circle cx="12" cy="12" r="5.800"/><path d="M12 8.500v7M8.500 12h7"/>',
  karren: '<path d="M2.500 6.500h13.500v6H2.500z" class="f"/><circle cx="9" cy="16" r="4.200"/><path d="M9 11.800v8.400M4.800 16h8.400M16 12l6-2.500"/>',
  hobel: '<path d="M2.500 17h19v-3.500h-4.500l-2-5h-5l-1.200 5H2.500z" class="f"/><path d="M12.500 8.500L11 13.500M17 13.500c.200-2 1.500-3 3.200-2.600"/>',
  markt:
    '<path d="M3 10l2-5h14l2 5z" class="f"/><path d="M3 10c0 1.500 1.300 2 3 2s3-.5 3-2c0 1.500 1.300 2 3 2s3-.5 3-2c0 1.500 1.300 2 3 2s3-.5 3-2"/><path d="M5 12v8.500M19 12v8.500M5 16h14"/>',
  person: '<circle cx="12" cy="6.500" r="3" class="f"/><path d="M6 21c0-5 2.500-8 6-8s6 3 6 8z" class="f"/>',
  lager: '<path d="M4 8l8-4 8 4v9l-8 4-8-4z" class="f"/><path d="M4 8l8 4 8-4M12 12v9"/>',
  buch: '<path d="M4 5.500c3-1 6-1 8 1 2-2 5-2 8-1v13.500c-3-1-6-1-8 1-2-2-5-2-8-1z" class="f"/><path d="M12 6.500V20"/>',
  pause: '<path d="M8.500 5v14M15.500 5v14" stroke-width="3"/>',
  lauf1: '<path d="M8 5l11 7-11 7z" class="v"/>',
  lauf2: '<path d="M4 5l9 7-9 7zM13 5l9 7-9 7z" class="v"/>',
  lauf3: '<path d="M2 6l6.500 6L2 18zM8.800 6l6.500 6-6.500 6zM15.600 6l6.500 6-6.500 6z" class="v"/>',
  auge: '<path d="M2.500 12c2.500-4.200 5.700-6.300 9.500-6.300s7 2.100 9.500 6.300c-2.500 4.200-5.700 6.300-9.500 6.300S5 16.200 2.500 12z" class="f"/><circle cx="12" cy="12" r="2.800"/>',
  zu: '<path d="M6 6l12 12M18 6L6 18"/>',
  auf: '<path d="M6 14.500l6-6 6 6"/>',
  ab: '<path d="M6 9.500l6 6 6-6"/>',
};

export function icon(name: string, title = ''): string {
  const label = title ? `role="img" aria-label="${title}"` : 'aria-hidden="true"';
  return `<svg class="bild" viewBox="0 0 24 24" ${label}>${PATHS[name] ?? ''}</svg>`;
}
