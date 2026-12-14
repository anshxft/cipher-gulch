# Asset credits (CC0 1.0 public domain unless a line says otherwise)

| File | Source | Processing |
|---|---|---|
| textures/plastered_wall_{diff,nor}.jpg | Poly Haven — Plastered Wall | 1k → 512 jpg |
| textures/sand_01_{diff,nor}.jpg | Poly Haven — Sand 01 | 1k → 512 jpg |
| textures/gravelly_sand_{diff,nor}.jpg | Poly Haven — Gravelly Sand | 1k → 512 jpg |
| textures/red_laterite_soil_stones_{diff,nor}.jpg | Poly Haven — Red Laterite Soil Stones | 1k → 512 jpg |
| textures/wood_floor_{diff,nor}.jpg | Poly Haven — Wood Floor | 1k → 512 jpg |
| textures/rusty_metal_02_{diff,nor,arm}.jpg | Poly Haven — Rusty Metal 02 | 1k → 512 jpg |
| models/cowboy.glb | Quaternius — Universal Base Characters (Superhero_Male) + Universal Animation Library (UAL1_Standard: Pistol_Idle_Loop, Walk_Loop, Jog_Fwd_Loop, Pistol_Shoot, Death01) | merged in Blender, textures removed, flat western colours |

## Player rifle (public/models/rifle.glb), CC BY 4.0
- "AKM | Free Lowpoly" by Vlasov Daniil (dan741vlasov), https://sketchfab.com/3d-models/409c8845a8034f92b860fdff752dc2dc, licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/.
- Changes: turned and resized, sling removed, textures shrunk to 1k / 512, attachment points added (scripts/blender/akm.py).

## Other guns and the knife (public/models), CC BY 4.0
All licensed CC BY 4.0, https://creativecommons.org/licenses/by/4.0/.
- `revolver.glb`: "Revolver Navy Colt 1851 Silver" by Johan Pindeville, https://sketchfab.com/3d-models/revolver-navy-colt-1851-silver-c254bb8ee01a4d9db9e6bbdc652d6c11
- `sniper.glb`: "Low Poly Mosin Sniper" by austincford, https://sketchfab.com/3d-models/low-poly-mosin-sniper-5472b7415ce14468bd19443422e30e08
- `shotgun.glb`: "Remington 870 Shotgun" by Milin Andrei, https://sketchfab.com/3d-models/remington-870-shotgun-6db0ad4764d14eee8f063eea3600071b
- `m4.glb`: "Classic M4" by Mateusz Woliński, https://sketchfab.com/3d-models/classic-m4-a747ebdbb3d941ecb09b459c62865a75
- `tommy.glb`: "Thompson submachine gun" by Kirhl, https://sketchfab.com/3d-models/thompson-submachine-gun-914b7507bfc0400192f68a0b32183e02
- `smg.glb`: "MP5 submachinegun" by Michael Karel, https://sketchfab.com/3d-models/mp5-submachinegun-2a9ce66fe96643fc8f20927401e5054c
- `lmg.glb`: "PKM Machine Gun" by Li Zheng, https://sketchfab.com/3d-models/pkm-machine-gun-79bc67a78b434e65950f0257fe5f09a5
- `lever.glb`: "Winchester Model 1873" by Tuuttipingu, https://sketchfab.com/3d-models/winchester-model-1873-f1f57078e79e49289e14f0a551b5b60e
- `double.glb`: "Double Barrel Shotgun" by Pepego, https://sketchfab.com/3d-models/double-barrel-shotgun-04741a40f2224cffafc343b0236d5bbe
- `mauser.glb`: "Mauser Gun C96" by Andriy Shekh, https://sketchfab.com/3d-models/mauser-gun-c96-be1e0793a5be47b199e3c97172e371df
- `heavypistol.glb`: "Desert Eagle" by ELIZION, https://sketchfab.com/3d-models/desert-eagle-cabde59f5cf24effaf80536e35d04e95
- `knife.glb`: "Fighting Ka-Bar knifes" by vitvitskyi, https://sketchfab.com/3d-models/fighting-ka-bar-knifes-b3c3a8c7c28349268f6631567cf01d8a
- Changes: turned and resized, display extras removed (slings, loose scopes, holster, spare rounds, scenery, two of three knives), textures shrunk, moving parts and attachment points added (scripts/blender/guns_textured.py).

## Sounds (public/sounds)
- `pistol.ogg`, `sniper.ogg`, `shotgun.ogg`, `heavy.ogg`: trimmed from "Gunshot sounds" by Vincent Sevedge, CC-BY 3.0 — https://opengameart.org/content/gunshot-sounds
- `rifle.ogg`: single shot trimmed from "sks.wav" in "Gunshot sounds" by Vincent Sevedge, CC-BY 3.0 — https://opengameart.org/content/gunshot-sounds

## HDRI (public/hdri)
- `goegap_1k.hdr`: "Goegap" by Greg Zaal, Poly Haven, CC0 — https://polyhaven.com/a/goegap
- `*_arm.jpg` (AO/roughness/metal packs) for the same Poly Haven textures, CC0, resized to 512 px.

## Sky (public/textures/sky_overcast.jpg, snow map)
- "Overcast Soil (Pure Sky)", Poly Haven, CC0, https://polyhaven.com/a/overcast_soil_puresky (tonemapped JPG: upper half, greyscale, 2048x512).

## Props (public/models/props)
- Cacti, wagons and the barrel cut from "CC0 ASSET PACK - OLD WEST TOWN" by NaiveGoblin, CC0 — https://naivegoblin.itch.io/old-west-asset-pack (extracted with scripts/extract-props.mjs)

## Reload sounds (public/sounds/reload_*.ogg)
- `reload_magout`, `reload_magin`: cut from "assaultriflereload1.wav" in "Gun Reload Sounds" (OpenGameArt, CC0) — https://opengameart.org/content/gun-reload-sounds
- `reload_bolt`: cut from "gunreload1.wav", same pack, CC0
- `reload_pump`: "shotguncock.wav", same pack, CC0
- `reload_clip`: "clipload1.wav" from "Gun Reload Sound Effects" (OpenGameArt, CC0) — https://opengameart.org/content/gun-reload-sound-effects

## First-person arms
- `models/hands.glb` — first-person hands, original work by the project owner (made for this game, no third-party licence).

## Bot rifle stances (public/models/bot_rifle.glb)
- Original, posed in Blender by scripts/blender/rifle_anims.py on the CC0 Quaternius skeleton (no third-party animation data).

## Uniform and glove textures (public/textures/kit_*.jpg)
- Original, baked from procedural shaders in Blender by scripts/blender/cloth_textures.py (faded denim twill, tan pebbled cowhide).

## Building kit (public/textures/kit_{siding,tin,brick,lumber}_*.jpg, public/models/kit/)
- Original, modelled and baked in Blender by scripts/blender/building_kit.py (lap siding, corrugated tin, brick, porch posts, window/door trim, shutters, cornices, chimney crowns, crates, troughs, lamp posts, lanterns, wells, fresh lumber, cross braces, derrick crane).

## Sound effects (public/sounds/step_*, hit, headshot, kill, switch, boom, pop, wind)
- Footsteps step_1..4, hit, headshot, kill, switch, boom, pop, wind: rendered with earshot (https://github.com/Leonxlnx/earshot, MIT). Its sounds are computed in code, partly from models learned from public-domain recordings; no third-party audio file is included. Files are mono Ogg, peak-normalised.
- Footsteps step_5..8: cut from "footsteps boots gravel dirt quick but separated.wav" by kyles — CC0 — https://freesound.org/people/kyles/sounds/452628/ (found via Openverse; MP3 preview, peak-normalised).
- hit_1..3, head_1..2, animal_1..6: from the purchased "SFX Pack" library the project owner holds a licence for (impacts: flesh, body punch, skull, face punch; animals: horse neigh and whinny, hawk, dog bark, chickens, cow). Converted to mono Ogg and peak-normalised. Replaces the earshot hit/headshot renders.
- ui_hover, ui_click, ui_start, cipher, win, lose, deny, sold: from the same purchased "SFX Pack" library (menu clicks, a lever, chimes, a buzz, coins). Trimmed, turned down and converted to mono Ogg.

## Bot soldier (public/models/soldier.glb)
- "Soldier" by Grab3D, CC0 1.0, https://grab3d.com/models/characters/soldier/ (file soldier-rigged.glb). The source says it is AI-assisted (Meshy mesh and textures, cleaned up in Blender). Thinned to 16k triangles and re-bound onto the Quaternius skeleton by scripts/blender/soldier.py.

## Winter town
- snow, slush textures: generated from noise by scripts/world/snow_tex.py (no third-party images).
- pines, frozen river: generated in code (src/map/Forest.tsx).
- bare oaks: modelled in Blender, scripts/blender/modern.py (no third-party assets).
- snow-map buildings (models/kit/facade.glb, textures/facade_wall_*): made from "Modular Urban Apartments Facade", Poly Haven, CC0, https://polyhaven.com/a/modular_urban_apartments_facade (thinned and assembled by scripts/blender/facade.py).
- fir trees (textures/fir_atlas.webp, fir_bark.jpg): rendered from "Fir Sapling Medium", Poly Haven, CC0, https://polyhaven.com/a/fir_sapling_medium
