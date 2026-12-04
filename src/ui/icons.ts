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
  eichenbohlen:
    '<path d="M3 9.500l12-3 6 2-12 3z" class="f"/><path d="M3 13.500l12-3 6 2-12 3z" class="f"/><path d="M6 9l1.500 2M10 8l1.500 2M14 7l1.500 2"/>',
  holzgeschirr:
    '<path d="M3 11h12c0 3.500-2.700 6-6 6s-6-2.500-6-6z" class="f"/><path d="M5 11c0-1 1.800-1.800 4-1.800s4 .8 4 1.800"/><path d="M16 17L21 5"/><ellipse cx="21.200" cy="4.600" rx="1.300" ry="2" class="f"/>',
  lehnstuhl:
    '<path d="M6 3.500h3v9H6z" class="f"/><path d="M6 12.500h11v2.500H6z" class="f"/><path d="M7 15l-.500 6M16 15l.500 6M6.500 18.500h10M17 12.500v-3"/>',
  bettstatt:
    '<path d="M3 8v12M21 13v7M3 13h18v4H3z" class="f"/><path d="M3 8h4v5H3z" class="f"/><path d="M8 13c0-1.500 1-2.200 2.500-2.200S13 11.500 13 13"/>',
  kunstkaestchen:
    '<path d="M4 10h16v9H4z" class="f"/><path d="M4 10l2-3.500h12l2 3.500"/><path d="M12 12l1.500 2-1.500 2-1.500-2z"/><path d="M7 14.500h2M15 14.500h2"/>',
  chorgestuehl:
    '<path d="M4 21V9c0-3 1.600-5.500 4-5.500S12 6 12 9c0-3 1.600-5.500 4-5.500S20 6 20 9v12" class="f"/><path d="M4 15h16M8 9v6M16 9v6"/>',
  ausbau:
    '<path d="M4 20l9-9" stroke-width="2.200"/><path d="M11 5.500l4-2.500 5 5-2.500 4-2-.500-3.500-3.500z" class="f"/><path d="M3 21h8"/>',
  spannsaege: '<path d="M4 4v16M20 4v16M4 12h16" stroke-width="1.800"/><path d="M5 4.500l14 0M5 19.500h14" class="f"/><path d="M6 19.500l1-1.500 1 1.500 1-1.500 1 1.500 1-1.500 1 1.500 1-1.500 1 1.500 1-1.500 1 1.500"/>',
  schnitzbank: '<path d="M3 15h14v2H3z" class="f"/><path d="M5 17l-1 4M15 17l1 4M13 15l3-6h2v2.500"/><path d="M7 11l7-2" stroke-width="2"/>',
  holzschuppen: '<path d="M3 9l18-3v2.500L3 11.500z" class="f"/><path d="M4 11v9M20 8v12"/><circle cx="8" cy="17" r="2" class="f"/><circle cx="12.500" cy="17" r="2" class="f"/><circle cx="10.200" cy="13.700" r="2" class="f"/><circle cx="17" cy="17" r="2" class="f"/>',
  leimkueche: '<path d="M6 10h12l-1.500 7h-9z" class="f"/><path d="M12 3v7M7 21l2-4M17 21l-2-4"/><path d="M9 21c0-1.500 1.300-2 3-2s3 .5 3 2" class="f"/>',
  drechselbank: '<path d="M3 13h18v2.500H3z" class="f"/><path d="M5 15.500L4 21M19 15.500l1 5.500M6 9h3v4H6zM15 9h3v4h-3z"/><path d="M9 10.500h6" stroke-width="2.400"/><path d="M4 4l16-1"/>',
  trockenboden: '<path d="M3 9l9-5 9 5" class="f"/><path d="M5 9v12M19 9v12"/><path d="M6 12h12M6 15h12M6 18h12" stroke-width="1.800"/>',
  saegegrube: '<path d="M2 17h20v4H2z" class="f"/><path d="M4 13h16" stroke-width="3"/><path d="M12 3v18" stroke-width="1.800"/><path d="M9.500 3h5"/>',
  intarsientisch: '<path d="M3 9h18v3H3z" class="f"/><path d="M5 12v9M19 12v9"/><path d="M12 3l1.200 2.300 2.500.2-2 1.600.7 2.400L12 8.300 9.600 9.500l.7-2.400-2-1.600 2.500-.2z" class="f"/>',
  bildschnitzerei: '<path d="M5 21V10c0-3.500 3-6.500 7-6.500s7 3 7 6.500v11z" class="f"/><path d="M9 21v-8c0-2 1.300-3.500 3-3.500s3 1.500 3 3.500v8"/>',
  mond: '<path d="M15.500 3.500a8.500 8.500 0 1 0 5 13.800A7 7 0 0 1 15.500 3.500z" class="f"/><path d="M18 5.500l.6 1.300 1.300.6-1.300.6-.6 1.300-.6-1.300-1.300-.6 1.300-.6z"/>',
  sonne: '<circle cx="12" cy="12" r="4.200" class="f"/><path d="M12 2.500v3M12 18.500v3M2.500 12h3M18.500 12h3M5.300 5.300l2.100 2.100M16.600 16.600l2.100 2.100M5.300 18.700l2.100-2.100M16.600 7.400l2.100-2.100"/>',
  glocke: '<path d="M6 17c1-1.500 1.200-3 1.200-6.500 0-3 2-5 4.800-5s4.800 2 4.800 5c0 3.500.2 5 1.200 6.500z" class="f"/><path d="M4.500 17h15M12 3v2.500"/><circle cx="12" cy="19.500" r="1.500" class="f"/>',
  rathaus: '<path d="M3 21V11l4-3 4 3v10z" class="f"/><path d="M11 21V9h7v12z" class="f"/><path d="M14.500 2l-2.500 5h5z" class="f"/><path d="M12 7h5M5.500 21v-4h3v4M14.500 13.500v2M5 12.500h4"/><circle cx="14.500" cy="10.500" r="1.200"/>',
  waage: '<path d="M12 3v17M7 21h10M4 7h16"/><path d="M4 7l-2.500 6h5zM20 7l-2.500 6h5z" class="f"/><circle cx="12" cy="4.500" r="1.200" class="f"/>',
  siegel: '<circle cx="12" cy="10" r="6.500" class="f"/><path d="M8.500 15.500L7 21.500l5-2.500 5 2.500-1.500-6"/><path d="M9.500 10l1.800 1.800 3.500-3.600"/>',
  zahnrad: '<path d="M10.300 2.800h3.400l.500 2.400 1.700.900 2.200-1.100 2.400 2.400-1.100 2.200.900 1.700 2.400.500v3.400l-2.400.500-.900 1.700 1.100 2.200-2.400 2.400-2.200-1.100-1.700.900-.500 2.400h-3.400l-.500-2.400-1.700-.900-2.200 1.100-2.400-2.400 1.100-2.200-.900-1.700-2.400-.500v-3.400l2.400-.500.900-1.700-1.100-2.200 2.400-2.400 2.200 1.100 1.700-.900z" class="f"/><circle cx="12" cy="12" r="3.200"/>',
  haus: '<path d="M3.500 11L12 4l8.500 7v10h-17z" class="f"/><path d="M3.500 11h17M9.500 21v-5.500h5V21M6.500 13.500h2M15.500 13.500h2M16 6.500V3.500h2v4.700"/>',
  uhr: '<circle cx="12" cy="12" r="8.500" class="f"/><path d="M12 6.500V12l3.500 2.500"/><path d="M12 3.500v1.300M20.500 12h-1.300M12 20.500v-1.300M3.500 12h1.300"/>',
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
