# مصر ولا Egypt؟ · Masr or Egypt?

A bilingual (Egyptian Arabic / English) open-world game in Three.js about the two sides of one country. It is built around the
"Egypt vs Masr" joke: two countries sharing one map, split by compound walls, Sahel gates and a dollar rate.

The map borrows real Cairo and Giza geography. The west bank "Masr" side has Dokki, Mohandessin,
Imbaba, Bulaq El Dakrour, Faisal and El Haram, laid on real street names: Tahrir, Sudan, 26th of July,
Faisal, El Haram, Mariouteya and the Ring Road. Kasr El Nil Bridge (with its lions), Abbas Bridge and the
Rod El Farag Axis cross the Nile. Garden City, Cairo Tower and a Fifth Settlement compound off the 90th
Streets make up "Egypt". The old North Coast and Sidi Abdel Rahman stand in for the two Sahels. Every
business, character and brand in the game is fictional.

No backend. Open `index.html` through any static server:

```
python3 -m http.server 8000   # then visit http://localhost:8000
```

Controls: WASD/arrows to move, mouse to look, F to enter/exit vehicles, E to talk/interact,
H horn, R radio, M map, L language, Esc pause. Touch controls appear on phones.

## Rendering

Three.js r187 is vendored as `js/three.bundle.min.js`: one classic script that sets `window.THREE` and
also carries `UnrealBloomPass` and `ShaderPass`. To rebuild it, run `tools/build-three.sh` (needs npm).

`js/render.js` holds the look:
- a shader sky dome and stylised Nile and sea water;
- HDR bloom and a colour grade (warm and dusty in Masr, clean in Egypt);
- instanced contact shadows and street-lamp light pools.

Facades, shopfronts, asphalt and street signs are painted onto canvas textures at load time in
`js/engine.js` and `js/world.js`. The pause menu has a Graphics switch (High/Fast) for slower phones.

## People and vehicles

`js/actors.js` builds everyone in code, with no model files.

People are one skinned mesh each, on an 18-bone skeleton:
- Bodies have adult proportions, faces, several hair styles, hijab, galabeya, abaya, sunglasses and phones.
- Long robes are skinned to both thighs, so the cloth swings with the stride.
- Animation is procedural: a walk and run cycle with knee bend, hip sway and counter-rotating shoulders.
- Idle poses include breathing and weight shifts, plus "on the phone", "hands behind the back" and "arms crossed".
- People make an Egyptian "wait" hand gesture while talking, throw their arms up at speeding cars, and turn their heads to follow you.

Cars are extruded side silhouettes with bevelled, smooth-shaded edges and real wheel arches:
- Bodies have glass you can see through, a visible driver and interior, and reflections from a pre-filtered sky map.
- Each body rides on a spring-damper: it rolls in corners, squats when accelerating and dives when braking.
- Front wheels steer, and scooters lean into turns.
