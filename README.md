# ⚡ PowerTrack

Controla tu **luz** y tu **pantalla** — hecho para el celular servidor (Termux + pm2 + bots de WhatsApp) y para el bolsillo.

| Módulo | Qué hace |
| --- | --- |
| 🔦 **Luz** | Registrá las lecturas del medidor (a mano o **escaneando con la cámara + IA**), y PowerTrack calcula tu consumo y recibo con la **tarifa BT5B de Lima (Pluz)** por bloques: 31–140 kWh S/ 0.6318 · >140 kWh S/ 0.6457 · cargo fijo S/ 4.80 · alumbrado S/ 12.75 · IGV 18% — **todo editable**. Proyección a fin de mes con lecturas intermedias, historial por meses y validación de lectura invertida. Y desde la v1.0.5: **Recordatorio de lectura** — aviso **nativo** diario a la hora que elijas, para que no se te pase anotar el medidor. |
| 🖥️ **Pantalla** | Wake Lock API con modos: **siempre** / **solo cargando** / bluetooth / **temporizador** + **modo vela** (pantalla atenuada para cuidar el AMOLED). Se rearma solo al volver a primer plano. Y desde la v1.0.4: **Apps en primer plano** — vigilante **nativo** que mantiene la pantalla encendida mientras **Termux** (o las apps que elijas) estén en uso, aunque PowerTrack esté cerrada. |

## ⬇️ Descargar el APK (Android)

**Link directo (siempre la última versión):**

```
https://github.com/RiderTrack/powertrack/releases/latest/download/PowerTrack.apk
```

### 🔄 Actualizar sin desinstalar

Cada build firma el APK con el **mismo keystore** (`signing/keystore.b64`) y sube el `versionCode` automáticamente → **instalás la nueva APK encima de la vieja** y Android la actualiza conservando tus datos. No desinstalás nunca.

> La primera vez Android pedirá "permitir instalar apps de fuentes desconocidas" — es normal para APKs fuera de la Play Store.

## 📱 Apps en primer plano (v1.0.4)

Hecho a medida para el **celular servidor**: mientras **Termux** (o cualquier app que elijas) esté en primer plano, la pantalla **no se apaga** — aunque PowerTrack esté cerrada. En la pestaña **Pantalla → Apps en primer plano**:

1. Activá el vigilante y elegí tus apps (ej.: **Termux**; también podés marcar la propia PowerTrack).
2. Android pedirá **una sola vez** el **«acceso de uso de apps»** — la app te lleva directo al ajuste.
3. Mientras cuida, verás una **notificación silenciosa** «PowerTrack · pantalla cuidada»: es el aviso de Android para que no cierre el vigilante.
4. Si reiniciás el teléfono, el vigilante **se rearma solo**.

Es un **servicio nativo** (no depende de la WebView, funciona siempre en el APK) — la misma opción que las apps de pago cobran como PRO, acá gratis.

## 🔔 Recordatorio de lectura (v1.0.5)

En la pestaña **Luz → Recordatorio de lectura**: elegí la hora (ej. 19:00) y PowerTrack te avisa **todos los días** para que no se te pase anotar la lectura del medidor.

- La alarma es **nativa** (AlarmManager): suena aunque PowerTrack esté cerrada — no es una notificación de la WebView.
- Android 13+ pide el permiso de notificaciones **una sola vez** al activarlo.
- Botón **«Probar aviso»**: suena el mismo aviso en unos segundos, para verificar que todo funciona.
- Si reiniciás el teléfono, el recordatorio **se rearma solo**.

## 🤖 Escáner de medidor con IA

Funciona con **tu propio token de Claude (BYO)**: ponelo en **Ajustes → Inteligencia Artificial**. Después, en Luz → "Escanear IA": sacás foto al medidor, la IA lee los números y **vos confirmás** (con corrección a mano si se equivocó). El token queda solo en tu dispositivo.

## 🔑 Firma / keystore

- `signing/keystore.b64` — keystore persistente del repo (RSA 2048, ~27 años de validez, alias `powertrack`).
- La CI lo decodifica y firma **cada build con la misma clave** → actualizaciones in-place.
- Si algún día querés pasarlo a Secrets: `Settings → Secrets and variables → Actions → KEYSTORE_BASE64` (el workflow le da prioridad) y borrá `signing/` del repo.
- ⚠️ **Nunca regeneres el keystore** salvo catastrofe: cambiar la firma = tener que desinstalar para actualizar.
- Huellas del keystore (para Firebase si algún día lo querés): workflow `Generate Keystore & Secrets`.

## 🛠️ Desarrollo

```bash
npm install
npm run dev        # http://localhost:3310
npm run build      # dist/ (la CI lo arma sola)
```

Stack: React 19 + Vite 6 + TypeScript + Tailwind 4 + Capacitor 6. Hecho sobre 🧱 TrackStack (familia Track: RiderTrack · WalletTrack · FitTrack · PlantTrack).

## 🌐 Versión web

La CI publica el build web en `docs/` (GitHub Pages) — buscá `powertrack` en la lista de tus Pages o abrí `https://<usuario>.github.io/powertrack/` si activás Pages en el repo.

## ⚙️ CI

- `build-apk.yml` — en cada push a `main`: build web → `cap add android` → ícono adaptativo ámbar → versionCode incremental (número de ejecución) → **APK firmado con el keystore persistente** → Release con el APK adjunto (link directo) → deploy web a `docs/`.
- `generate-keystore.yml` — utilidad manual: muestra huellas SHA1/SHA256 y base64 del keystore.

## 📝 Notas de tarifa

Valores por defecto según el usuario (nov 2026, sin IGV, Pluz BT5B Lima). El precio del **bloque 1 (1–30 kWh) quedó estimado** — abrí Tarifas y ajustalo con el valor exacto de tu recibo (2 taps). Todo el cálculo (bloques progresivos + cargo fijo + alumbrado + IGV) se recalcula al instante.
