# Motor de respaldo SimProX en la nube (Cloud Run u otro contenedor).
# Construir desde la raíz del repositorio:
#   docker build -f deploy/cloud/Dockerfile -t simprox-motor .
# El paquete del motor se baja de la distribución oficial y se verifica por SHA-256.
FROM debian:12-slim
ARG TARGETARCH
ARG DWSIM_VERSION=10.2.15
ARG DWSIM_SHA256_AMD64=4cf39e00e479a24f6af1352618eb8aab63b1825c9d10b06d033c6028fc114c3f
ARG DWSIM_SHA256_ARM64=ee9ed325637d5971bcd0ccf904662765acef9d0d7c8b907e855ee35a9e1394a6
# El motor es .NET 10 autocontenido: sin libicu aborta al arrancar; libssl3 y libgssapi-krb5-2 las carga bajo demanda.
# Se extrae solo /opt/dwsim-mcp: el paquete trae un lib/ real que pisaría el enlace /lib de Debian y rompería la imagen.
RUN apt-get update \
 && apt-get install -y --no-install-recommends ca-certificates curl python3 libfontconfig1 libicu72 libssl3 libstdc++6 libgcc-s1 zlib1g libgssapi-krb5-2 \
 && case "$TARGETARCH" in amd64) sha="$DWSIM_SHA256_AMD64";; arm64) sha="$DWSIM_SHA256_ARM64";; *) echo "Arquitectura no admitida: $TARGETARCH" >&2; exit 1;; esac \
 && curl --fail --location --retry 3 --max-time 240 -o /tmp/dwsim.deb \
      "https://github.com/DanWBR/dwsim10/releases/download/v${DWSIM_VERSION}/dwsim-mcp_${DWSIM_VERSION}_${TARGETARCH}.deb" \
 && printf '%s  %s\n' "$sha" /tmp/dwsim.deb | sha256sum --check - \
 && dpkg-deb --fsys-tarfile /tmp/dwsim.deb | tar --extract --directory / ./opt/dwsim-mcp \
 && rm -f /tmp/dwsim.deb \
 && apt-get purge -y curl && apt-get autoremove -y && rm -rf /var/lib/apt/lists/*
RUN useradd --system --create-home --home-dir /home/sim sim
WORKDIR /app
COPY server.py dynamic_tank_mcp.py recycle.py adjust.py column.py reactor.py evaporator.py separator.py crystallizer.py package.json ./
COPY site ./site
COPY deploy/cloud/entrypoint.sh /usr/local/bin/simprox-entrypoint
RUN chmod 755 /usr/local/bin/simprox-entrypoint
USER sim
ENV HOME=/home/sim DOTNET_BUNDLE_EXTRACT_BASE_DIR=/tmp/dotnet DOTNET_CLI_TELEMETRY_OPTOUT=1 PORT=8080
EXPOSE 8080
ENTRYPOINT ["/usr/local/bin/simprox-entrypoint"]
