// Bundled into js/three.bundle.min.js by tools/build-three.sh.
// Exposes three.js plus the post-processing addons the game uses as a classic global (window.THREE),
// so the rest of the game can stay plain <script> files with no import map or CDN.
import * as T from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
window.THREE = Object.assign({}, T, { UnrealBloomPass, ShaderPass });
