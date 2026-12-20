# Deadline Highway (Edición 2026)

Sucesor espiritual moderno de *Zombie Highway* construido en **WebGL2 PBR (Three.js r187)** y empaquetado como **APK de Android firmado con Capacitor 7**.

![Icono Deadline Highway](public/icon-512.png)

## Novedades v1.7.0 (Arranque Instantáneo sin Lag, Alta Velocidad y Control Ágil)

- **Arranque sin Lag y Cero Tirones al Spawnear**:
  - Texturas PBR 4x más ligeras al iniciar (`buildRoadTextures` `1024 → 512`, secundarias `512 → 256` con coordenadas escaladas proporcionalmente).
  - `PostFX` (`EffectComposer`, `UnrealBloomPass` y `HalfFloatType`) ahora se inicializa de forma diferida **solo** en preset `ULTRA`; en `HIGH` y `PERFORMANCE` el arranque no reserva FBOs ni compila shaders extra.
  - **Caché de geometrías y materiales** en `ZombieBuilder.ts` (`prewarmZombieCache`) y **obstáculos compartidos con ruedas ligeras de 2 mallas** en `ObstacleManager.ts` (reemplaza `MeshPhysicalMaterial` y `buildCarWheel` de 15 mallas por vehículo estacionado).
  - **Pre-compilación de shaders WebGL2** (`renderer.compile`) al arrancar con un grupo temporal fuera de cámara.
- **Alta Velocidad desde el Primer Segundo**:
  - Las partidas arrancan lanzadas al **94% de la velocidad máxima** (`~162–194 km/h` base según vehículo, `interceptor: 48`, `nomad: 45`, `viper: 54`, `titan: 48`) con **2 filas escalonadas de tráfico** pre-generadas (`z = -105` y `-165`), timers iniciales más ágiles y FOV de crucero ampliado (`63°+`).
- **Control Móvil Ágil y Pad Deslizante Unificado**:
  - Nuevo **`#steer-pad` táctil unificado** (`210×92 px`, compacto en móviles horizontales `186×84 px` junto al HUD reducido para cero solapamiento) con `setPointerCapture` y `touch-action: none` para tocar o deslizar continuamente izquierda↔derecha sin perder el toque.
  - Respuesta de dirección 2.5x más viva (`InputManager.ts`), cambio instantáneo de sentido (`0.72`), inclinación de giroscopio más cómoda (`±20°`), mayor `headingRate` (`18.5`) y agarre lateral (`11.0`) manteniendo el balanceo bajo (`3°–5°`).

## Novedades v1.6.0 (El Mecánico del Yermo — Compañero estilo Mad Max)

- **Compañero 3D Esculpido sobre el Vehículo (`CompanionBuilder.ts`)**: Personaje jorobado estilo Chumbucket (*Mad Max*) sentado en una **montura tubular de acero soldada** en la parte trasera de los 4 vehículos (*V8 Interceptor* entre los tanques dobles ampliados, *Nomad 4x4* en la baca con llanta de refacción en la compuerta trasera, *Viper GT-X* en la cubierta trasera y *Titan War-Rig* en la caja). Incluye torso/cráneo esculpidos, chaleco de cuero, gafas de soldar de latón ámbar, gorro de cuero, joroba asimétrica y **bufanda carmesí articulada** que ondea con la velocidad.
- **Auto-Reparación con Soldadura en Marcha (`CompanionSystem.ts`)**: Cuando la armadura baja del `88%` (tras `2.2 s` de pausa después de un choque), el mecánico se inclina y suelda el chasis continuamente (`+3.2 HP/s`, hasta `+4.4 HP/s` sin zombis aferrados) con animación de llave inglesa y lluvia de chispas eléctricas azul-blancas y ámbar. También dispara una ráfaga de soldadura al usar `+ REPARAR` / `R`.
- **Defensa con Arpón de Chatarra**: Vigila y gira hacia los zombis aferrados (`CLINGING >= 1.1 s`), disparando cada `6.5 s` un arpón de chatarra con trazador ámbar (`42` de daño perforante + `0.9 s` de aturdimiento), sonido, sangre, recompensas y aviso en el HUD (`MECÁNICO · ARPÓN!` / `MECÁNICO · BAJA!`).
- **Reacción Física Completa**: Respira y mira alrededor en el garaje 3D, se inclina por fuerzas G al girar, se agacha durante el Nitro y reacciona al rebote de la suspensión.

## Novedades v1.5.0 (Chasis Anclado, Ejes Conectados y Giro con Nariz Real)

- **Pivote de Rolido en el Eje (`chassisPivot`)**: La carrocería ahora pivota alrededor de la altura real de los ejes (`rollCenterY = wheelR`) en lugar del suelo (`y = 0`), manteniendo los pasos de rueda ajustados sobre las llantas durante curvas e impactos.
- **Suspensión y Bajos Conectados (sin huecos flotantes)**:
  - **Bandeja inferior negra mate y largueros de chasis**, pasos de rueda semicirculares huecos (`openEnded: true`) con pared interna oscura estrictamente detrás de cada neumático (sin tapar los rines ni radios).
  - **Ejes sólidos delantero y trasero**, diferencial trasero fundido, **4 amortiguadores coilover** ámbar y **brazos inferiores de control** que se articulan dinámicamente en cada fotograma (`setSuspensionVisual(suspY, roll, pitch)` sin asignaciones en heap).
  - Compresión vertical acotada (`[-0.12, +0.055]`) para que el chasis se hunda en los golpes y jamás flote separado de las llantas.
- **Balance Giro (`yaw`) vs Inclinación (`roll`) de Muscle Car Pesado**:
  - Se redujo drásticamente el balanceo lateral en curvas normales (~2.5°–5°, `±0.04–0.085 rad`) y se eliminó el par falso de vuelco (`counterSteer`) cuando no hay zombis aferrados.
  - Se corrigió el multiplicador de velocidad lateral en `PhysicsSystem.ts` (`1.18 -> 0.92`) y se potenció la respuesta de la trompa (`maxHeading = 0.36`, `yaw` hasta `±0.44 rad`, ruedas delanteras hasta `0.52 rad`), logrando que primero apunte claramente la nariz hacia el carril.
  - Las 4 llantas permanecen firmemente apoyadas en el asfalto durante conducción normal; solo se inclina el vehículo completo cuando un vuelco por zombis es inminente (`|stability| > 0.65`).
- **Cámara sin Contragiro Artificial**: Se eliminó el desplazamiento inverso por `yaw` para que el giro real de la trompa destaque con claridad frente a las líneas rectas de la autopista.

## Novedades v1.4.0 (Inercia Real, Suspensión con Rebote, Cámara Elástica y Marcas de Derrape)

- **Giro con Pivote Delantero e Inercia Trasera (modelo bicicleta)**: Al cambiar de carril o esquivar, primero gira el eje delantero (`heading`) siguiendo las ruedas y el tren trasero / velocidad lateral (`vx`) lo sigue con inercia dependiente del agarre (menor en lluvia). Se calcula el ángulo real de deslizamiento trasero (`rearSlip`) y sobreviraje (`yaw`).
- **Suspensión y Amortiguación Subamortiguada (overshoot y rebote real)**:
  - **Body Roll** con rebote elástico al enderezar tras un giro fuerte (`k=52, c=5.4`).
  - **Compresión vertical y cabeceo (`suspY`, `pitch`)** en impactos directos, roces laterales (*glancing hits*), barriles/barricadas destruidas, zombis que se aferran (*cling*), atropellos (*roadkill*), raspados (*scrape*) y botes en el guardarraíl.
  - **Nitro *squat* corregido** (morro arriba / trasera hundida `+X` al activar Nitro) y picado de morro (`-X`) al frenar o chocar.
  - La sombra de contacto AO bajo el auto se comprime y oscurece dinámicamente según `suspY` (`setSuspensionVisual`).
- **Cámara Persecución Elástica Independiente**: Seguimiento lateral con resorte amortiguado (`camX`/`camVx`), retraso natural que revela el giro independiente del coche respecto al carril, anticipación suavizada y horizonte casi nivelado para leer con claridad el *body roll* del chasis.
- **Contacto Constante con el Asfalto**: Nuevo `InstancedMesh` de **180 marcas de derrape / estelas húmedas** detrás de ambas ruedas traseras (una sola *draw call*, alineadas con el `yaw`), además de cortinas dinámicas de **salpicaduras de agua plateada/blanca** en capa dedicada `waterPoints` al girar en *Tormenta Costera* y polvo ocre en el yermo.

## Novedades v1.3.0 (Mad Max, Conducción Dinámica y Optimización 60 FPS)

- **Optimización Android (adiós al lag)**: El preset `HIGH` por defecto ahora renderiza directo con MSAA hardware y DPR nativo (`≤ 1.85`), sin `EffectComposer` ni bloom pesado (`ULTRA` usa bloom a media resolución + CAS + MSAA 2x). Se eliminaron todas las `PointLight` dinámicas de farolas, obstáculos y fogonazos (reemplazadas por halos aditivos y un solo foco `SpotLight` frontal), reduciendo drásticamente las recompilaciones de shaders; `SEGMENT_COUNT` bajó de `10` a `8`, el cielo FBM pasó a 3 octavas, el shadow map a `512` con frustum ajustado (`±22`) y se añadió salvaguarda adaptativa de DPR (`< 36 FPS`).
- **Manejo Dinámico (cero desplazamiento lateral rígido)**: Física con **`yaw` de dirección y sobreviraje/derrape (`driftAngle`)**, balanceo lateral de suspensión, **oscilación vertical por baches (`suspY`)**, sacudida física al impactar, mordida progresiva en el volante y cámara dinámica con contragiro, anticipación de mirada y nube de polvo ocre al derrapar.
- **Rediseño Mad Max**: *V8 Interceptor* ("Pursuit Special") en acero desgastado con **sobrealimentador cromado Weiand V8** (3 válvulas rojas + poleas y correa con vibración del motor), **ariete frontal con púas**, **4 escapes laterales *zoomie*** con llamas nitro, **doble tanque cilíndrico trasero**, postura *muscle rake*, bujes con púas y mejoras para *Nomad 4x4*, *Viper GT-X* y *Titan War-Rig*. Bioma 0 transformado en **Autopista del Yermo** con agujas de roca arenisca, terreno terracota y letreros oxidados (`SECTOR 09 · CIUDADELA` / `RUTA 66 · EL YERMO`).

## Novedades v1.2.0 (Nitidez PC, Lluvia Realista y Sistema de Reparación)

- **Resolución Nativa & Nitidez AMD FidelityFX CAS**: Sincronización real de `devicePixelRatio` en `EffectComposer`, render target WebGL2 `HalfFloatType` con **MSAA 4x** (capado de forma segura al soporte del dispositivo), anisotropía **16x** y pase de nitidez adaptativa CAS + etalonaje fílmico (*split-tone*).
- **Atmósfera y Detalle Estilo PC (*Days Gone / GTA IV-V / Dead Space*)**: Sombras de oclusión ambiental (AO) bajo el vehículo, obstáculos y zombis; pinos del noroeste del Pacífico; postes eléctricos con cables catenarios continuos; ojos de gato reflectantes ámbar; matrícula trasera y **barra de armadura diegética** integrada en la trasera del vehículo; señalización vial con retroiluminación sutil legible en tormenta.
- **Lluvia Realista**: Se sustituyeron los trazos azules gruesos por **cintas translúcidas plateadas instanciadas**, anillos finos de salpicadura en el asfalto mojado, rocío tras los neumáticos traseros y gotas sutiles en los bordes de la lente.
- **Sistema de Reparación y Balance de Daño**: Mayor armadura base (`180–360 HP`), menor DPS de zombis aferrados, mitigación de daño en roces laterales (*glancing hits*), aparición frecuente de **botiquines de reparación (`repair_kit`)** en carriles seguros y botón activo **`+ REPARAR (N)`** / tecla **`R`** (usa kits o 40 de chatarra de emergencia) con SFX mecánico y chispas verdes.

## Novedades v1.1.0 (Edición 2026)

- **Modelado 3D Esculpido (Cero "cajas")**: Carrocerías *lofted* multi-sección con cabina cónica (*tumblehome*), neumáticos curvos `LatheGeometry` con discos de freno y pinzas, jaula antivuelco tubular, zombis anatómicos de 12 articulaciones (cráneo esculpido + mandíbula móvil + extremidades orgánicas), barreras New Jersey inclinadas, tambores acanalados, autobuses abovedados y terreno continuo FBM estratificado sin costuras con árboles secos ramificados.
- **Iluminación Realista**: Tarde nublada cruda con nubes FBM procedurales, bloom sobrio (sin brillos artificiales) y faros/farolas que se encienden automáticamente solo al entrar a *Tormenta Costera* y *Zona de Cuarentena Nocturna*.
- **Física Lógica de Zombis**: Aparición lejana en arcenes o tras vehículos abandonados (`z ≤ -96 m`), carrera diagonal real, atropello frontal (*Roadkill*), agazapamiento de anticipación, salto parabólico con coherencia estricta de lado, esquive real al girar y anclaje directo al chasis (*bodyGroup*) para rodar con el auto.
- **4 Vehículos esculpidos con mejoras**: *V8 Interceptor*, *Nomad 4x4*, *Viper GT-X* y *Titan War-Rig*.
- **5 Armas tácticas con mejoras**: *M9 Táctica*, *M870 Combate*, *Vector-X SMG*, *Magnum .50 AP* y *Arc-Railgun 2026* (pulso EMP).
- **4 Biomas progresivos**: *Autopista del Yermo*, *Tormenta Costera*, *Zona de Cuarentena* y *Amanecer de Sangre*.
- **Audio Procedural Web Audio** + controles duales (**Táctil** y **Giroscopio** con calibración y háptica) + idioma ES/EN.

## Instalación del APK en Android

1. Descarga `DeadlineHighway-v1.7.0.apk` desde **Google Drive** (enlazado en la sección **Releases** de este repositorio).
2. En tu teléfono Android, abre el archivo descargado.
3. Si el sistema lo solicita, permite **"Instalar aplicaciones desconocidas"** para tu navegador o gestor de archivos.
4. Instala y abre **Deadline Highway**. El juego funciona 100% offline en orientación horizontal (landscape).

## Desarrollo y Compilación

```bash
# Instalar dependencias
npm install

# Ejecutar pruebas unitarias (física, solver de corredores, progresión, director IA)
npm test

# Servidor local de desarrollo
npm run dev

# Compilación web de producción
npm run build

# Sincronizar con Android y compilar APK release
npm run cap:sync
cd android && ./gradlew assembleRelease
```

## Estructura del Proyecto

```text
src/
├── core/        # Tipos, constantes, EventBus y GameEngine principal
├── systems/     # PhysicsSystem, AIDirector, WeaponSystem, ProgressionSystem, InputManager, NativeBridge
├── graphics/    # ProceduralTextures (PBR + Sobel), EnvironmentLighting (PMREM + cielo), PostFX
├── entities/    # VehicleBuilder (ExtrudeGeometry biselado), ZombieBuilder, ParticleSystem
├── world/       # HighwayManager y ObstacleManager
├── audio/       # SoundEngine procedural Web Audio
├── ui/          # UIManager y localización ES/EN
└── __tests__/   # Pruebas unitarias Vitest
```

## Licencia

Uso personal y educativo.
