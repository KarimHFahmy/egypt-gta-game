# مصر ولا Egypt؟ · Masr or Egypt?

A bilingual (Egyptian Arabic / English) open-world game in Three.js about the two sides of one country. It is built around the
"Egypt vs Masr" joke: two countries sharing one map, split by compound walls, Sahel gates and a dollar rate.

The map borrows real Cairo and Giza geography. The west bank "Masr" side has Dokki, Mohandessin,
Imbaba, Bulaq El Dakrour, Faisal and El Haram, laid on real street names: Tahrir, Sudan, 26th of July,
Faisal, El Haram, Mariouteya and the Ring Road. Kasr El Nil Bridge (with its lions), Abbas Bridge and the
Rod El Farag Axis cross the Nile. Garden City, Cairo Tower and a Fifth Settlement compound off the 90th
Streets make up "Egypt". Every business, character and brand in the game is fictional.

The Sahel is the Mediterranean North Coast, west of Alexandria, not the Nile. In the game, the Ring Road
runs north out of Giza and becomes the Cairo–Alexandria Desert Road:
- the toll plaza, chalet billboards, the Wadi El Natrun rest stop and pivot farms line the way;
- it reaches the coast at the western edge of Alexandria, with the Nile Delta's fields to the east;
- from there the International Coastal Road runs west, first past the old family chalets and free
  public beach of "Good Sahel", past El Alamein, then to the walled resort and chalets of "Evil Sahel",
  and ends at the Ras El Hekma building site.

Distances are compressed: about 750 m of desert road and 1 km of coast. A Sahel bus at the Dokki
microbus station skips the drive. The big map (M) has two sheets, Cairo and the North Coast; click to switch.

## Story

Ten missions. The first six are a morning at the ahwa, a microbus shift, a koshary delivery into the compound, the
neighbourhood gam'eya, the two Sahels, and a last look from Kasr El Nil Bridge. Four more link the two sides: Om Hassan
needs the clinic behind the wall, Hamada's microbus gets towed, Yasmine asks to see where you live, and the power goes out
on match night. Choices are stored as
story flags and come back later:
- named characters say new lines once a mission is behind you (Salah, Fathy, Hamada, Om Hassan, Hajj Reda,
  Nour, Yasmine…);
- if you cover Hajj Reda's 50 pounds, he pays it back the next day, worth less after inflation;
- if you invite Yasmine to Good Sahel, she turns up at Sayed's corn cart;
- the ending reads all of it back.

## Making a living

`js/life.js` holds everything outside the main story:
- Rent (plus the gam'eya, once you've joined) falls due every three days and rises with prices. Miss it once and Om Hassan
  covers you. Miss it twice and you either take Nour's job or sleep at the ahwa.
- The microbus fund: Hamada has a used one for sale, and its price climbs with inflation and the dollar. What you put in counts at
  that day's price. Once it's yours, your pay goes up with prices too.
- Shifts and deliveries go sideways: a rider who won't pay, a checkpoint, a power cut, a sheep, the wrong villa.
- A two-week calendar has match nights at the ahwa and Ramadan nights with lanterns and a free iftar table.
- "My card" (pause menu and ending) draws a picture of your story to save or share.

Saves are versioned (older saves are migrated on load). Camera shake can be turned off in the pause menu.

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

`js/gfx.js` holds what the High graphics setting adds:
- PBR surfaces: a normal and roughness texture for each road, wall and ground material, worked out from the painted canvases at load
  time, so there is nothing extra to download;
- planar reflections: the scene is mirrored once per frame for the Nile, the sea, the lagoon and street puddles;
- volumetric light: sun shafts marched against the shadow map, street-lamp halos and headlight beams, at low resolution;
- grass blades and pebbles scattered around the camera, always in the same places;
- a governor that drops volumetrics, then reflections, then resolution if the frame rate stays low.

Fast mode uses plain materials and skips all of these.

Facades, shopfronts, asphalt and street signs are painted onto canvas textures at load time in
`js/engine.js` and `js/world.js`. The pause menu has a Graphics switch (High/Fast) for slower phones.

`js/flora.js` builds the trees: date palms with arching fronds, a dry skirt and dates, and dense street trees with
whitewashed trunks, some of them poincianas in flower. Leaves are alpha-tested cards that sway in the wind.

`js/dress.js` puts things on the ground, on the buildings (AC units, washing, neon) and in the rooms: litter, bin bags, tyre tracks and dry grass in Masr; hedges, flower beds
and raked sand in Egypt; the ahwa, the rest stop and the beach club with its dancers.

At night, surfaces near the ground pick up a street-lamp glow (sodium amber in Masr, white LED in Egypt), asphalt mirrors
the sky and the setting sun, and bulbs are strung over the streets around the ahwa. Mission markers dim at night and fade
as you walk into them.

## People and vehicles

`js/actors.js` holds the animation and the vehicles, which are built in code with no model files.

People (`js/people.js`) are one skinned mesh each, on a 22-bone skeleton with a jaw, eyelids and eyes:
- Five body types, fifteen faces, fitted clothes, hair, headscarves, galabeyas and abayas, all in one shared texture and material.
- Three levels of detail, switched by distance. They blink, glance around and move their mouths when they talk.
- The bodies, skins, hair and clothes come from [MakeHuman](https://www.makehumancommunity.org/), whose assets are released
  under CC0. `tools/people/build.py` and `pack.mjs` fit and pack them into `js/people-data.js` and `assets/people/`; robes and
  scarves are generated there. If that data can't load, simple built-in bodies are used instead.
- Animation is procedural: a walk and run cycle with knee bend, hip sway and counter-rotating shoulders.
- Idle poses include breathing and weight shifts, plus "on the phone", "hands behind the back" and "arms crossed".
- People make an Egyptian "wait" hand gesture while talking, throw their arms up at speeding cars, and turn their heads to follow you.

Cars are extruded side silhouettes with bevelled, smooth-shaded edges and real wheel arches:
- Bodies have glass you can see through, a visible driver and interior, and reflections from a pre-filtered sky map.
- Each body rides on a spring-damper: it rolls in corners, squats when accelerating and dives when braking.
- Front wheels steer, and scooters lean into turns.

## Performance

Measured with `renderer.info` on a fixed set of views. Before this pass the spawn street drew 6.9 M triangles in
429 draw calls; it now draws about 0.8 M in about 240:
- All parked cars are one `BatchedMesh`, culled per car. Each car has three versions: the full body near the
  camera, a reduced one to ~110 m, and a few boxes beyond.
- Traffic past ~44 m is drawn from one `BatchedMesh` holding a low-detail version of every vehicle type.
  A per-vertex paint mask lets each instance keep its own paint colour, and lamp vertices still glow at night.
  Near vehicles keep their full meshes, springs and wheels.
- Instanced props (trees, palms, umbrellas, dishes, lamps) are split into 450 m cells so whole cells cull.
- Static scenery past the fog distance is skipped. The far plane stays long for the skyline landmarks.
