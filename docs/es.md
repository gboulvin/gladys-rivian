# Rivian

Vehículos Rivian: batería, autonomía, cierre, climatización y ubicación.

## Instalación

1. En Gladys, abra **Integraciones** y después la tienda de integraciones externas.
2. Busque **Rivian** y haga clic en **Instalar**.
3. Espere a que el contenedor arranque: la integración aparece en la lista.

## Configuración

Abra la pestaña **Configuración** e inicie sesión con su cuenta Rivian (la de la aplicación móvil):

- **Correo de Rivian** y **Contraseña de Rivian**;
- **Código de un solo uso**: Rivian puede enviar un código por SMS o correo en el primer inicio de sesión. Introdúzcalo, guarde de nuevo y luego puede vaciar el campo;
- **Unidad de distancia**: kilómetros o millas;
- **Intervalo de actualización**: frecuencia de lectura de los vehículos (5 minutos por defecto). Leer demasiado a menudo puede mantener el vehículo despierto y descargar la batería.

El botón **Probar la conexión con Rivian** comprueba el inicio de sesión y cuenta sus vehículos. La contraseña nunca se registra; solo se conservan los tokens de sesión, en el almacenamiento privado de la integración.

## Uso

Sus vehículos aparecen en la pestaña de descubrimiento: añádalos. Cada vehículo expone:

- nivel de batería, autonomía, límite de carga;
- estado de carga y cable conectado;
- puertas y compuertas cerradas (cerrado solo si todo está cerrado);
- estado del clima y temperatura del habitáculo;
- cuentakilómetros y ubicación (`latitud,longitud`).

## Escenas y paneles

**Disparadores**: _Estado de carga cambiado_ (carga iniciada o detenida) y _Cierre cambiado_ (cerrado o abierto), con el vehículo y el estado como filtros y el nivel de batería como variable. Se envía un evento por cambio.

**Acción**: _Actualizar un vehículo_ lee el vehículo de inmediato y devuelve batería, autonomía, carga y cierre a las siguientes acciones de la escena.

**Widget**: _Vehículo Rivian_ muestra en directo la batería y la autonomía, el estado de carga, cierre y clima, y un botón de actualización.

## Límites

- Todo pasa por la nube de Rivian (sin acceso local); la integración solo funciona con cuentas de los países donde Rivian está presente (Estados Unidos y Canadá).
- Las funciones son de **solo lectura**: el cierre y el clima aún no se pueden controlar desde Gladys, porque Rivian solo acepta esas órdenes de una llave de teléfono registrada.
- La API de Rivian no está documentada oficialmente y puede cambiar sin previo aviso.

## Ayuda

¿Una pregunta o un problema? Pregunte en el [foro de la comunidad de Gladys](https://community.gladysassistant.com) o abra un issue en el [repositorio de GitHub](https://github.com/gboulvin/gladys-rivian/issues).
