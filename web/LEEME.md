# Atochess web · prueba de concepto

Versión para navegador: partida contra Stockfish y análisis de jugadas, todo
ejecutándose en el dispositivo del jugador (PC, Mac, Android, iPhone/iPad).
El hosting solo entrega archivos: no necesita PHP, base de datos ni procesos.

Esta carpeta es independiente de la app Android (Gradle solo compila `app/`).

## Contenido

| Ruta | Qué es |
|---|---|
| `index.html`, `css/`, `js/` | la página |
| `engine/` | Stockfish 17.1 lite, un hilo, WebAssembly (~7 MB) + licencia GPLv3 |
| `vendor/chess.js` | reglas del ajedrez (chess.js 1.4.0, BSD-2) |
| `img/` | piezas (las "Tipo Lichess" de la app) y logos |
| `.htaccess` | tipo `application/wasm`, HTTPS, compresión y caché |

## Subir a Hostinger

1. hPanel → **Archivos → Administrador de archivos** (o FTP).
2. Abrir `public_html` (o la carpeta de un subdominio, p. ej. `ajedrez.tu-dominio`).
3. Subir **todo el contenido** de `web/`, incluido `.htaccess` (es un archivo oculto:
   si el administrador no lo muestra, activar "mostrar archivos ocultos").
   Lo más rápido: comprimir `web/` en un .zip, subirlo y usar "Extraer".
4. Verificar que el sitio tenga SSL activo (hPanel → Seguridad → SSL).
5. Abrir la dirección en el navegador. La primera visita descarga el motor
   (unos 7 MB); después queda en caché.

## Probar en el computador sin subir nada

Hace falta un servidor local (abrir `index.html` con doble clic no funciona,
los navegadores no cargan el motor desde `file://`). Con Node instalado:

```bash
npx --yes http-server web -p 8080 -c-1
```

y abrir `http://localhost:8080`.

## Requisitos del navegador

Chrome, Edge, Firefox u Opera actuales; Safari en macOS 11+ e iOS/iPadOS 16+.

## Diferencias con la app

- Stockfish 17.1 **lite** (red pequeña) en vez de Stockfish 16 completo: algunas
  notas del análisis pueden diferir de las de la app, pero en la web siempre se
  repiten igual (un hilo, hash limpio por jugada, límite de 1,5 millones de nodos).
- Solo español, una paleta y las piezas Tipo Lichess. Sin reloj, sin 2 jugadores,
  sin grabaciones ni historial, sin libro de aperturas ni comentarios tácticos.
