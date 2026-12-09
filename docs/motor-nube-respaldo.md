# Motor de respaldo en la nube (opcional)

Estado: **desplegado en Google Cloud Run y verificado con cálculos reales (0.57.0)**. Sirve para cuando los motores de Windows y Debian no responden.
Sin las variables `CLOUD_ENGINE_URL` y `CLOUD_ORIGIN_KEY` el Worker se comporta exactamente como antes.

## Cómo funciona

- El Worker intenta primero el motor elegido. Solo si **no se puede contactar** (error de conexión o túnel caído, es decir, una respuesta que no es JSON) reintenta en el motor de la nube.
  Un motor que responde (aunque diga «ocupado» o «límite») o que agota los 55 s **no** deriva a la nube.
- La respuesta del respaldo lleva la cabecera `X-SIM-Engine-Fallback: cloud`. Desde 0.57.0 la interfaz la lee: el cálculo queda rotulado «Nube», se registra en la actividad y el administrador recibe un aviso.
- La derivación automática del Worker vale **solo para cálculos**. Las consultas de estado y catálogo nunca se responden con la nube en lugar del motor elegido (hasta 0.56.16 sí ocurría y el monitor mostraba datos de la nube como si fueran de Windows o Debian).
- Modo automático de la interfaz: Windows → Debian → Nube. La nube solo se prueba si ninguno de los dos responde y se abandona apenas uno vuelve. El administrador también puede fijarla en el selector («Fijar respaldo · Nube») para probarla sin apagar las PC.
- En Estado de motores, la tarjeta de nube se consulta solo con el botón «Comprobar nube»; las demás se actualizan solas.
- La imagen (`deploy/cloud/Dockerfile`) baja el motor oficial DWSIM MCP 10.2.15 (SHA-256 verificado, amd64 y arm64), lo arranca solo en `127.0.0.1` con un token aleatorio y expone el gateway de SimProX. El gateway solo acepta pedidos con la clave de origen y el nombre de host configurado.

## Medido (Linux x86_64, motor 10.2.15, sin contenedor)

20 de 20 ejemplos calculan; los 10 casos de `validate_debian_examples.py` coinciden con las referencias de Windows. Cada cálculo tarda entre 0,2 y 0,5 s; el motor está listo en ~1,4 s; memoria ~670 MB tras las pruebas. No se construyó la imagen ni se ejecutó en arm64.

## Puesta en marcha en Google Cloud (Cloud Run)

Requiere cuenta de Google Cloud con facturación habilitada (el uso previsto cabe en el nivel gratuito mensual, pero hay que verificarlo en la [página de precios](https://cloud.google.com/run/pricing)).

1. Crear un proyecto, activar Cloud Run, Artifact Registry, Cloud Build y Secret Manager, y crear un repositorio de Artifact Registry `simprox`.
2. Crear la clave de origen y guardarla como secreto: `openssl rand -hex 32` → Secret Manager `sim-cloud-origin-key`.
3. Construir: `gcloud builds submit --config deploy/cloud/cloudbuild.yaml --substitutions=_IMAGE=REGION-docker.pkg.dev/PROYECTO/simprox/motor .`
4. Desplegar con una sola instancia y escala a cero:
   `gcloud run deploy simprox-motor --image REGION-docker.pkg.dev/PROYECTO/simprox/motor --region REGION --memory 2Gi --cpu 1 --min-instances 0 --max-instances 1 --concurrency 8 --timeout 60 --allow-unauthenticated --set-secrets SIM_ORIGIN_KEY=sim-cloud-origin-key:latest --set-env-vars SIM_PUBLIC_HOST=pendiente.example`
   (`--allow-unauthenticated` es necesario porque el Worker no usa credenciales de Google; el acceso lo protege la clave de origen.)
5. Con la URL que muestra el despliegue (`https://simprox-motor-NUMERO.REGION.run.app`) y también la forma corta que muestre la consola, actualizar `SIM_PUBLIC_HOST` con **todos** los nombres de host separados por comas, sin `https://`.
6. En Cloudflare, cargar `CLOUD_ENGINE_URL` (la URL con `https://`) y el secreto `CLOUD_ORIGIN_KEY` (el mismo valor del paso 2).
7. Crear una alerta de presupuesto de US$ 1 en Facturación. No compartir la clave en chats ni commits.

## Actualizar la imagen de la nube

Valores de este despliegue: proyecto `simprox`, región `us-central1`, servicio `simprox-motor`, repositorio de imágenes `us-central1-docker.pkg.dev/simprox/simprox/motor`. Si `gcloud services enable` informa que falta la facturación, hay que vincular una cuenta de facturación al proyecto antes de seguir (Cloud Run, Artifact Registry y Cloud Build la exigen aunque el uso previsto quede en el nivel gratuito).

La imagen lleva el código del gateway (`server.py`) de la versión con la que se construyó. Hay que reconstruirla y volver a desplegarla **solo** cuando cambie el gateway (el Estado de motores avisa si su versión es anterior a la mínima compatible, `data-gateway-min-version`). Desde Cloud Shell:

```bash
cd ~/lemeit-sim && git pull
gcloud builds submit --config deploy/cloud/cloudbuild.yaml --substitutions=_IMAGE=REGION-docker.pkg.dev/PROYECTO/simprox/motor .
gcloud run deploy simprox-motor --image REGION-docker.pkg.dev/PROYECTO/simprox/motor --region REGION
```

Sin más opciones, el despliegue conserva la memoria, los límites, los secretos y las variables ya configurados. Para reiniciar sin cambiar el código, desplegar una revisión nueva: `gcloud run services update simprox-motor --region REGION --update-env-vars REINICIO=$(date +%s)`.

Para probar, apagar los túneles de Windows y Debian y calcular un ejemplo: debe responder el respaldo. Medir el tiempo del primer cálculo tras un rato sin uso.

## Alternativa: Oracle Cloud (máquina Ampere A1 gratuita, arm64)

El paquete `dwsim-mcp_10.2.15_arm64.deb` existe, pero **no se probó la ejecución en arm64**. Oracle puede retirar instancias que considere ociosas y a veces no hay capacidad al crearlas. La imagen se puede construir con `TARGETARCH=arm64`.
