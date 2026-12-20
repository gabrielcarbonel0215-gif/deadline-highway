# Deadline Highway (Edición 2026)

Sucesor espiritual moderno de *Zombie Highway* construido en **WebGL2 PBR (Three.js r187)** y empaquetado como **APK de Android firmado con Capacitor 7**.

![Icono Deadline Highway](public/icon-512.png)

## Novedades v1.1.0 (Edición 2026)

- **Modelado 3D Esculpido (Cero "cajas")**: Carrocerías *lofted* multi-sección con cabina cónica (*tumblehome*), neumáticos curvos `LatheGeometry` con discos de freno y pinzas, jaula antivuelco tubular, zombis anatómicos de 12 articulaciones (cráneo esculpido + mandíbula móvil + extremidades orgánicas), barreras New Jersey inclinadas, tambores acanalados, autobuses abovedados y terreno continuo FBM estratificado sin costuras con árboles secos ramificados.
- **Iluminación Realista**: Tarde nublada cruda con nubes FBM procedurales, bloom sobrio (sin brillos artificiales) y faros/farolas que se encienden automáticamente solo al entrar a *Tormenta Costera* y *Zona de Cuarentena Nocturna*.
- **Física Lógica de Zombis**: Aparición lejana en arcenes o tras vehículos abandonados (`z ≤ -96 m`), carrera diagonal real, atropello frontal (*Roadkill*), agazapamiento de anticipación, salto parabólico con coherencia estricta de lado, esquive real al girar y anclaje directo al chasis (*bodyGroup*) para rodar con el auto.
- **4 Vehículos esculpidos con mejoras**: *V8 Interceptor*, *Nomad 4x4*, *Viper GT-X* y *Titan War-Rig*.
- **5 Armas tácticas con mejoras**: *M9 Táctica*, *M870 Combate*, *Vector-X SMG*, *Magnum .50 AP* y *Arc-Railgun 2026* (pulso EMP).
- **4 Biomas progresivos**: *Autopista Abandonada*, *Tormenta Costera*, *Zona de Cuarentena* y *Amanecer de Sangre*.
- **Audio Procedural Web Audio** + controles duales (**Táctil** y **Giroscopio** con calibración y háptica) + idioma ES/EN.

## Instalación del APK en Android

1. Descarga `DeadlineHighway-v1.1.0.apk` desde **Google Drive** (enlazado en la sección **Releases** de este repositorio).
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
