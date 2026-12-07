# Fuentes y licencias

## DWSIM

Motor: DWSIM 10.2.15, Daniel Wagner Oliveira de Medeiros y colaboradores.
Repositorio: https://github.com/DanWBR/dwsim10/tree/v10.2.15

Los ocho PNG de `assets/dwsim/` son copias sin modificar de
`engine/DWSIM.Drawing.SkiaSharp/Icons/` de esa versión:
material_stream.png, energy_stream.png, mixer.png, splitter.png, heater.png, cooler.png, reactor_conversion.png, reactor_equilibrium.png.
Su presentación en el editor aplica un filtro CSS de color; no se reemplaza la autoría.
Se conserva la licencia GPL en DWSIM-GPL-3.txt. Estos símbolos proceden de la
distribución abierta; no se incorporaron recursos de Patreon/Plus.

La aplicación y su integración se distribuyen bajo GPL-3.0-or-later.
El servidor y la interfaz propios están en este repositorio; no se modificó el motor.
Este proyecto es una integración pedagógica independiente y no una edición oficial de DWSIM.

## Diseño SimProx y antecedentes

SimProX usa el monograma Σ/X en óxido y crema. La apariencia retro conserva la paleta histórica de negro, blanco y rojo. Los tokens y
el cambio de tema activos están en simprox-theme.css y theme-toggle.js; no cargan
lemeit-theme.css ni importan tipografías de Google Fonts. Se usan fuentes locales.

La versión inicial se apoyó en Lemeit Design:
https://github.com/lemeit/lemeit-design. Se conservan las copias históricas
vendor/lemeit-theme.css y vendor/lemeit-common.js, su licencia MIT y el README
original LEMEIT-README.md como atribución y trazabilidad. Ya no son la hoja de
estilos activa del simulador. El pie y el icono de tema proceden de la adaptación
anterior del sitio propio tex.lemeit.ar; se conserva su atribución.

La finalidad pedagógica y sin finalidad comercial describe el propósito de este
proyecto; no cambia las licencias de distribución de DWSIM ni de los componentes.

## Datos y modelos

Los compuestos y modelos se consultan al motor local. No se reemplazan propiedades
por valores ficticios. IAPWS-IF97 se restringe en esta interfaz a agua pura.
La disponibilidad de otro modelo no implica que sea adecuado para cualquier mezcla.
Los ejemplos son cálculos de modelos, no mediciones experimentales.

Pie, marca tipográfica y control de tema: adaptación del sitio propio https://tex.lemeit.ar/ (lemeit/aboutme, apps/tex/site). No se reutiliza el logotipo TeX como identidad del simulador.

Marca SimProX: logotipo vectorial propio en assets/sim-logo.svg.

### Masas molares para la calculadora

`compound-masses.json` contiene masas molares reales exportadas mediante la API
DWSIM MCP 10.2.15 desde ConstantProperties.Molar_Weight. No son estimaciones ni
una base de constantes cinéticas. Se conservan las atribuciones y la licencia de
DWSIM indicadas arriba; las propiedades no disponibles no se completan artificialmente.

## Símbolos del PFD

Port a SVG del modo de dibujo predeterminado de DWSIM (DrawMode 0).
Copyright Daniel Wagner Oliveira de Medeiros y colaboradores de DWSIM.
El port se distribuye bajo GNU GPL versión 3, incluida en DWSIM-GPL-3.txt.
SimProx se distribuye bajo GPL-3.0-or-later, compatible con el port bajo GPLv3.

Fuente principal: https://github.com/DanWBR/dwsim10/tree/c8cdb6593f0c58d02ffe9dd1f9a47cd4c16eca12/engine/DWSIM.Drawing.SkiaSharp/GraphicObjects

- Shapes: AbsorptionColumn, Compressor, Cooler, CSTR, EnergyStream, Expander,
  HeatExchanger, Heater, MaterialStream, Mixer, PFR, Pump, RigorousColumn,
  SeparatorVessel, Splitter, Tank y Valve.
- Shapes/ConversionReactor y Shapes/EquilibriumReactor usan ShapeGraphic.DrawReactor.
  Shapes/Polymerization hereda el dibujo de CSTR.
- Válvula de seguridad: https://github.com/DanWBR/dwsim10/blob/c8cdb6593f0c58d02ffe9dd1f9a47cd4c16eca12/engine/DWSIM.UnitOperations/UnitOperations/ReliefValve.vb
- Se contrastó con https://github.com/DanWBR/dwsim/tree/1abf72d1b6b41d3e9a8cc770d3cc4e8fc76e5766/DWSIM.Drawing.SkiaSharp/GraphicObjects.
  La captura incluye POLY-1, cuya clase de dibujo está en DWSIM 10. La imagen
  permite identificar el modo y la familia de código, pero no la compilación exacta.

Asap SemiBold, distribuida por DWSIM, se incluye bajo SIL Open Font License 1.1.
Ver Asap-OFL.txt.

## Exportación vectorial

El exportador reutiliza la geometría SVG del PFD y Asap SemiBold. El SVG y el PDF
incluyen la fuente para que los rótulos se puedan abrir fuera del portal. Se
mantienen las licencias GPL del port y SIL OFL 1.1 de la tipografía descritas arriba.

El PDF usa los paquetes de navegador publicados de [jsPDF 4.2.1](https://github.com/parallax/jsPDF/tree/v4.2.1)
y [svg2pdf.js 2.9.0](https://github.com/yWorks/svg2pdf.js/tree/v2.9.0). Los archivos
UMD están en `vendor/` y se sirven desde el portal. Ver `jsPDF-MIT.txt` y
`svg2pdf-MIT.txt`. Los encabezados de los paquetes conservan sus avisos de terceros.

## Logotipo de Debian

`assets/debian-openlogo.svg` es el logotipo de uso abierto de Debian, © 1999 Software in the Public Interest, Inc., con licencia CC BY-SA 3.0.
Fuente: https://www.debian.org/logos/openlogo-nd.svg. Se usa sin cambios para identificar el paquete para Debian. Debian es una marca registrada de SPI.

## Íconos propios

`assets/tecito.svg` y los íconos de plataforma de la portada (ventana de Windows, sin relación con el logotipo de Microsoft) son dibujos propios de SimProX, con la misma licencia del proyecto (GPL-3.0-or-later). «Windows» es una marca registrada de Microsoft y solo se nombra para indicar compatibilidad.
