# status.davidsmh.es

Página de estado pública del homelab de davidsmh.es: servidor, webs y servicios, en modo lista con el historial de 90 días.

- **Web estática** en GitHub Pages: `index.html`, `style.css` y `app.js`, sin compilar nada. Sigue disponible aunque el servidor de casa esté caído.
- **Datos**: `GET https://avisos.davidsmh.es/public/status`. Los da el vigilante externo, un Worker de Cloudflare que comprueba todo cada 5 minutos y guarda el historial diario. Su código está en el repo privado de cloudflare-edge (`workers/avisos`).
- La página se refresca cada minuto. El endpoint se cachea 60 s.

Para añadir o quitar un servicio, edita el catálogo `PUB` del Worker `avisos`. Esta web no necesita cambios.
