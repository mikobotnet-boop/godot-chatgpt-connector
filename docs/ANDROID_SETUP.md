# Configuración en Android

## Estado del editor Android

El editor Android de Godot 4 es **experimental**:

- La interfaz no está adaptada a pantallas táctiles; se recomienda teclado y ratón.
- El editor Android **no exporta proyectos por sí solo**. Para exportar se necesita
  GABE (Godot Android Build Environment), una app aparte.
- Algunos problemas de teclado Bluetooth siguen abiertos en Godot.

## Cómo encaja este conector

El plugin se conecta **hacia afuera** al relay, así que el teléfono no necesita
puertos abiertos ni estar en la misma red que el servidor.

Requisitos:

1. Editor Godot 4.8 para Android instalado.
2. El addon `chatgpt_connector` copiado al proyecto (por ejemplo, mediante almacenamiento compartido o Git).
3. Variables de entorno `CHATGPT_CONNECTOR_URL` y `CHATGPT_CONNECTOR_TOKEN` visibles para el editor.
   Falta comprobar si el editor Android permite definirlas; si no, el plugin no conectará.
4. Servidor relay accesible por HTTPS desde el teléfono.

## Pendiente de verificar

- Que `relay_client.gd` (WebSocket) funcione en el editor Android.
- Que el dock se muestre correctamente en pantalla pequeña.
- Que la ruta del proyecto sea accesible desde el editor Android.

No se recomienda usar Android como entorno principal de desarrollo en esta versión.
