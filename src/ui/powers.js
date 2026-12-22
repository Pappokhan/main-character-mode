// Same as ../powers.js. Chrome injects each file once per frame, so the interface side needs its own copy.
// The eight powers. Shared by the Meet page, the floating button and the practice page.
(() => {
  const M = (globalThis.__MCM__ = globalThis.__MCM__ || {});
  M.POWERS = [
    { id: 'optic',    name: 'Optic blast',   color: '#ff3b30', cast: 1500, vanish: 1700, gesture: 'Hold a V sign beside your eyes',                 exit: 'You burn away from the eyes outward' },
    { id: 'mask',     name: 'Steel mask',    color: '#1fd65f', cast: 2600, vanish: 2300, gesture: 'Raise two fists side by side',                    exit: 'Green fire climbs you; the mask goes last' },
    { id: 'portal',   name: 'Portal',        color: '#ff9a1f', cast: 1500, vanish: 2000, gesture: 'Draw a circle in the air with one finger',        exit: 'The portal closes with you inside' },
    { id: 'telepath', name: 'Telepath fade', color: '#a06bff', cast: 1500, vanish: 2000, gesture: 'Touch a fingertip to your temple',                exit: 'You ripple, turn to glass and fade' },
    { id: 'claws',    name: 'Claw slashes',  color: '#ffe14d', cast: 650,  vanish: 1300, gesture: 'Hold up three fingers, then swipe',               exit: 'You split into strips that slide apart' },
    { id: 'bifrost',  name: 'Bifrost',       color: '#2fc6ff', cast: 1100, vanish: 1500, gesture: 'Raise one open palm above your eyes',             exit: 'A rainbow beam pulls you skyward' },
    { id: 'snap',     name: 'The snap',      color: '#b9a48c', cast: 350,  vanish: 3000, gesture: 'Snap your fingers',                               exit: 'You crumble to ash and blow away' },
    { id: 'rings',    name: 'Gold rings',    color: '#ffc52e', cast: 1700, vanish: 1700, gesture: 'Show both open palms',                            exit: 'The rings close in from head and foot' }
  ];
  M.clamp = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x));
  M.ease = (x) => { x = M.clamp(x); return x * x * (3 - 2 * x); };
})();
