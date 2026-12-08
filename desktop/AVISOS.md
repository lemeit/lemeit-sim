# Licencias y fuentes de SimProX Desktop

Copyright © Luciano Lamaita y colaboradores. SimProX se distribuye bajo la licencia GNU GPL versión 3 o posterior. El texto íntegro de la licencia acompaña la aplicación. La aplicación se entrega sin garantía, según los términos de la GPL.

`FUENTES.txt` identifica el código de SimProX y DWSIM para esta compilación. Los scripts de compilación e instalación están en el repositorio enlazado allí. Junto a una descarga pública debe estar disponible, sin cargo, el código fuente correspondiente a ese binario, incluidas las dependencias que deban acompañarlo. El SHA-256 identifica el archivo descargado.

## Componentes incluidos

- **DWSIM MCP 10.2.15.** El código de DWSIM se publica bajo GPLv3. El motor se ejecuta como proceso separado. El encabezado de licencia de DWSIM y sus créditos se mantienen junto con el paquete. Las bibliotecas del motor tienen sus propios términos. El archivo `dwsim-mcp.deps.json` enumera las dependencias resueltas de esa compilación.
- **OSLO.** Las compilaciones con el motor actual incluyen `Microsoft.Research.Oslo.dll`, enlazada por el reactor tubular de DWSIM. La [descarga oficial de OSLO de Microsoft Research](https://www.microsoft.com/en-us/download/details.aspx?id=52643) contiene términos de uso no comercial. Está pendiente confirmar una autorización aplicable a la DLL exacta o sustituirla en DWSIM y verificar los resultados. Mantener las compilaciones con esa dependencia en revisión antes de volver a distribuirlas.
- **Dependencias del motor.** Está pendiente verificar los derechos y avisos de las DLL de CAPE-OPEN que distribuye DWSIM y conservar las licencias y fuentes aplicables de iTextSharp-LGPL 4.1.6. Revisar el inventario resuelto antes de publicar.
- **Lanzador de escritorio.** Tauri ofrece MIT o Apache-2.0. `Cargo.lock` registra la resolución de dependencias de Rust. Verificar los avisos de los crates que se compilan en el binario y acompañar la distribución con sus textos de licencia.
- **Interfaz y recursos.** Los avisos del editor se incluyen en `site/licenses/`. Allí están las atribuciones de DWSIM y los textos de la OFL de Asap y MIT de jsPDF y svg2pdf. El logo abierto de Debian se atribuye a SPI bajo CC BY-SA 3.0.

## Windows

- **Python embebido.** El texto de licencia de Python se incluye en `python/LICENSE.txt`.
- **Microsoft .NET.** La publicación autocontenida de DWSIM usa el paquete NuGet del runtime para Windows. En el instalador 0.54.30 alpha 3, [Microsoft.NETCore.App.Runtime.win-x64 10.0.15](https://www.nuget.org/packages/Microsoft.NETCore.App.Runtime.win-x64/10.0.15) declara MIT. Los paquetes nuevos conservan en `dotnet/` la licencia, los avisos de terceros y la referencia a la versión de NuGet que corresponda.
- **Microsoft Edge WebView2.** El instalador incluye el redistribuible autónomo para instalar el runtime cuando falta. Los [términos del redistribuible se consultan en la descarga de WebView2](https://developer.microsoft.com/en-us/microsoft-edge/webview2/#download-section). Antes de redistribuir, verificar los términos y la aceptación aplicable al componente. WebView2 puede recopilar datos de diagnóstico y utilizar Microsoft Defender SmartScreen. Ver [datos y privacidad de WebView2](https://learn.microsoft.com/es-es/microsoft-edge/webview2/concepts/data-privacy) y la [declaración de privacidad de Microsoft](https://privacy.microsoft.com/privacystatement). Las condiciones de estos runtimes se aplican a sus respectivos componentes.

## Debian y kit sin conexión

En el `.deb`, Python y GTK/WebKitGTK se declaran como dependencias de Debian. El motor incluido trae su runtime .NET para Linux. Sus licencias y avisos se incluyen en el directorio `dotnet/` de la documentación del paquete.

El kit redistribuye paquetes Debian sin modificarlos. Preservá sus avisos internos. `FUENTES-DEBIAN.tsv` registra cada binario, el paquete fuente, su versión exacta y la referencia al archivo histórico Debian Snapshot. Antes de publicar el kit, comprobar la disponibilidad de esas fuentes y ofrecer acceso junto a la descarga. Si se entrega en un medio físico, incluir las fuentes correspondientes en el medio o cumplir una de las modalidades aplicables de la licencia de cada componente.
