# SetBoard

Aplicación web progresiva (**PWA**, *offline-first*) para la gestión digital de alineaciones y rotaciones de voleibol (**6x6 oficial** y **4x4 Minivoley en rombo**) pensada para árbitros y entrenadores desde cualquier móvil, tablet u ordenador.

## Características principales

- **100 % Offline-First (0 pérdida de datos):**
  - Todo se guarda al instante en **IndexedDB** dentro del teléfono (con solicitud de almacenamiento persistente).
  - Funciona en modo avión tras abrirse la primera vez (Service Worker con caché completa).
  - Copia de seguridad y restauración en un archivo `.json` en 1 toque.
- **Triple canal de entrega (nunca detiene un partido):**
  1. **En línea / Local:** envío directo por código de partido (`#8775K`) con cola de reintentos automática (*Outbox*) si cae la red, y sincronización instantánea entre pestañas en el mismo dispositivo.
  2. **QR Ultra-Compacto Offline:** genera un código QR diminuto (~35 caracteres con verificación CRC) de cuadros grandes que se escanea rápido incluso con móviles antiguos o poca luz.
  3. **Hoja Digital / Entrada rápida:** vista de alto contraste en pantalla completa y entrada manual de emergencia por zonas.
- **Modo Entrenador:**
  - Plantillas de equipos reutilizables (dorsales, nombres, roles, líberos, capitán).
  - Pista interactiva con zonas I–VI marcadas, toque para colocar/intercambiar o arrastrar y soltar, además de teclado numérico gigante sin usar el teclado del sistema.
  - Botones de rotación en un toque (`Rotar ↻ / ↺`), `Copiar del set anterior`, plantillas guardadas y validación reglamentaria automática (evita dorsales repetidos, líberos en el sexteto inicial o huecos vacíos).
- **Modo Árbitro:**
  - Creación de partidos en 2 segundos con código corto y QR de invitación.
  - Vista cara a cara de ambos equipos con botón de **Cambio de campo**, opción **Ocultar hasta recibir ambos** (*fair-play*) y **Validar / Bloquear Set**.
  - Seguimiento de **rotaciones en vivo** durante el set (`R1–R6` y saque activo) sin alterar la alineación inicial enviada.
  - **Impresión / PDF** de la hoja oficial de los 5 sets.

---

## Cómo probarla en tu ordenador y en tu móvil (misma Wi-Fi)

```bash
npm install
npm run dev -- --host
```

Abre la URL local en tu PC o usa la IP de red que muestra Vite (por ejemplo `http://192.168.1.X:5173`) en el navegador de tu móvil.

- Pulsa **“Cargar datos de prueba”** en la pantalla inicial para probar al instante el partido demo `#8775K` y los equipos de ejemplo.
- Puedes abrir **Entrenador** en una pestaña (o móvil) y **Árbitro** en otra:
  - En el mismo dispositivo se sincronizan al momento.
  - Entre dos móviles sin configurar ningún servidor, usa **“QR / Hoja Offline”** en Entrenador y **“Escanear alineación”** en Árbitro (o escribe/pega el código compactado `VL1|...`).

---

## Tests y compilación de producción

```bash
npm test
npm run build
```

---

## Despliegue gratuito en Cloudflare (0 €/mes para empezar)

### 1. Frontend PWA (Cloudflare Pages)
1. Sube el proyecto a GitHub o compila con `npm run build` (genera `dist/`).
2. En **Cloudflare Pages**, conecta el repositorio con:
   - **Build command:** `npm run build`
   - **Build output directory:** `dist`
3. *(Opcional)* Si quieres sincronización remota por internet entre móviles distintos, añade la variable de entorno `VITE_API_URL` apuntando a tu Cloudflare Worker.

### 2. Backend remoto ligero (opcional, en `cloudflare-worker/`)
Si solo quieres probar o usar entrega presencial por QR/Hoja Digital, no hace falta desplegar el Worker. Para envío remoto por internet entre pabellones/banquillos:

```bash
cd cloudflare-worker
npm install
npx wrangler kv namespace create MATCHES_KV
# Copia el id devuelto en cloudflare-worker/wrangler.toml
npm run deploy
```

Luego configura `VITE_API_URL=https://tu-worker.tu-subdominio.workers.dev` en Cloudflare Pages (o en un archivo `.env.local` en local).
