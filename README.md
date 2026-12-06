# godot-chatgpt-connector

Conector que permite a ChatGPT y Claude trabajar con el editor de Godot 4.8 beta
a través de MCP (Model Context Protocol).

## Estado

**Esqueleto inicial (v0.1.0).** La estructura y los contratos están definidos;
la mayoría de las herramientas aún no están implementadas.

## Arquitectura en una línea

ChatGPT/Claude → HTTPS (MCP) → `server/` (relay) ← WebSocket saliente ← plugin en el editor Godot

Ver [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Requisitos

- Godot 4.8 beta (ver [docs/COMPATIBILITY.md](docs/COMPATIBILITY.md))
- Node.js 20 o superior
- URL HTTPS pública para el servidor (p. ej. cloudflared en desarrollo)
- Plan de ChatGPT o Claude con conectores personalizados

## Puesta en marcha (desarrollo)

1. Copia `godot-plugin/addons/chatgpt_connector/` a tu proyecto Godot y actívalo en
   Proyecto → Configuración del proyecto → Plugins.
2. En `server/`: `cp .env.example .env`, completa las variables y ejecuta `npm install && npm start`.
3. Expón el servidor con HTTPS y registra la URL `/mcp` como conector en ChatGPT o Claude.

## Seguridad

Lee [docs/SECURITY.md](docs/SECURITY.md) antes de exponer el servidor. Por defecto
todas las herramientas son de solo lectura.

## Licencia

Pendiente de definir.
