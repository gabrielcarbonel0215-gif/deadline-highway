# Modelos 3D externos (`.glb` / `.gltf`)

Deadline Highway ahora soporta **modelos 3D esculpidos reales** mediante `GLTFLoader` sin cambiar el código del juego.  
Si un archivo `.glb` existe en estas carpetas, el juego lo carga y escala automáticamente; si no existe, usa el modelo procedural de respaldo.

## Estructura de archivos

```text
public/models/
  vehicles/
    interceptor.glb
    nomad.glb
    viper.glb
    titan.glb
  zombies/
    runner.glb
    brute.glb
    leaper.glb
    volatile.glb
    riot.glb
```

## Recomendaciones para Web + Android APK
- **Formato**: `.glb` binario con texturas PBR integradas (BaseColor, Normal, Roughness/Metallic).
- **Polígonos recomendados**:
  - Auto del jugador: `12,000 – 35,000` tris.
  - Cada zombie: `3,000 – 8,000` tris.
- **Texturas**: `1024×1024` (o `2048×2048` solo para el auto principal).
- **Orientación**: frente del auto/zombie apuntando hacia **`-Z`** (o `+Z`, el juego lo normaliza y apoya sobre `y = 0`).
- **Fuentes gratuitas con licencia libre**:
  - [Sketchfab](https://sketchfab.com/features/free-3d-models) (filtro *Downloadable + CC Attribution*, formato glTF/GLB)
  - [Mixamo](https://www.mixamo.com/) (zombies con esqueleto y animaciones `Running`, `Jump`, `Hit`)
  - [Quaternius](https://quaternius.com/) (packs low/mid-poly optimizados)

Después de copiar los `.glb`, ejecuta:
```bash
npm run build
```
Para actualizar también el APK de Android:
```bash
npm run cap:sync
```
