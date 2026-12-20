# Deadline Highway (Edición 2026)

Sucesor espiritual moderno de *Zombie Highway* construido en **WebGL2 PBR (Three.js r187)** y empaquetado como **APK de Android firmado con Capacitor 7**.

![Icono Deadline Highway](public/icon-512.png)

## Novedades 2026

- **Motor Gráfico 3D PBR**: Texturas procedurales con mapas normales (filtro Sobel), mapas de rugosidad con charcos reflectivos, iluminación atmosférica HDR, cielo dinámico con `PMREMGenerator`, sombras suaves, niebla exponencial, haces de faros volumétricos Fresnel y post-procesado cinematográfico (`UnrealBloomPass` + viñeta reactiva + aberración cromática en Nitro/daño + `OutputPass`).
- **4 Vehículos esculpidos con mejoras**:
  - *V8 Interceptor* (fastback blindado equilibrado)
  - *Nomad 4x4* (SUV táctico con alta estabilidad)
  - *Viper GT-X* (hiper-interceptor ágil con Nitro extendido)
  - *Titan War-Rig* (camión ariete pesado capaz de destrozar barricadas)
- **5 Armas tácticas con mejoras**: *M9 Táctica*, *M870 Combate*, *Vector-X SMG*, *Magnum .50 AP* y *Arc-Railgun 2026* (pulso EMP que despega y aturde infectados cercanos).
- **5 Arquetipos de Infectados**: *Corredor*, *Bruto* (alto peso/torque de vuelco), *Saltador* (ataca el capó), *Volátil* (explota al morir) y *Antidisturbios* (blindaje que exige armas AP).
- **4 Biomas progresivos**: *Atardecer Árido*, *Tormenta Costera* (lluvia 3D intensa y relámpagos dinámicos), *Zona de Cuarentena* (noche con faros e incendios) y *Amanecer de Sangre*.
- **Mecánica de Raspado (Scrape Kills) y Física de Vuelco**: Usa los autos abandonados, autobuses y barricadas para arrancar zombis colgados, cargar Nitro y mantener el balance.
- **Audio Procedural Web Audio**: Motor V8 dinámico, 5 firmas de disparo, raspado metálico, gruñidos paneados en estéreo, lluvia y truenos — 100% sintetizado sin archivos externos pesados.
- **Controles Duales (Móvil y PC)**:
  - **Móvil (Android)**: Intercambiable en Ajustes entre **Táctil** y **Giroscopio (Inclinación)** con calibración de centro, sensibilidad y vibración háptica nativa.
  - **PC**: `A`/`D` o `←`/`→` conducir · `Q` disparar izquierda · `E` disparar derecha · `W`/`↑`/`F` disparar capó · `Espacio`/`Shift` Nitro · `1`–`5` cambiar arma · `P`/`Esc` pausa.
- **Director de IA con Carril Garantizado**: Alterna ciclos *Buildup → Peak → Breather* y verifica matemáticamente un carril transitable de ancho mínimo en cada fila de obstáculos.
- **Idioma**: Español por defecto (cambiable a Inglés en Ajustes).

## Instalación del APK en Android

1. Descarga `DeadlineHighway-v1.0.0.apk` desde la sección **Releases** de este repositorio (o desde tu copia en Google Drive).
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
