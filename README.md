# 🌱 SIAAC

<p align="center">
  <img
    src="Archivos_repo_IMG,ETC/B%C3%BAho%20SIAAC%20en%20vigilancia%20activa%20animada.gif"
    alt="Mascota de SIAAC en vigilancia activa"
    width="280"
  />
</p>

## Sistema Inteligente de Agricultura Asistida por Computadora

SIAAC es una plataforma integral para proteger y supervisar cultivos mediante
sensores, cámaras e inteligencia artificial. El sistema detecta actividad en
las zonas agrícolas, registra eventos con evidencia, muestra lecturas en tiempo
real, envía notificaciones y permite activar respuestas disuasivas desde un
panel web.

> **Estado:** prototipo funcional en desarrollo
> **Objetivo:** monitoreo agrícola inteligente, trazable y seguro

### ✨ ¿Qué puede hacer SIAAC?

| 🌾 Agricultura | 🤖 Automatización | 🔐 Seguridad |
| --- | --- | --- |
| Cultivos y zonas georreferenciadas | Detección con YOLO | Registro y login |
| Cámaras y sensores en tiempo real | Alertas y notificaciones | Verificación por correo |
| Reportes PDF/CSV | ESP32, Raspberry Pi y MQTT | JWT, roles y segundo factor |

## 🖥️ Vista general

```mermaid
flowchart LR
    PIR[Sensor PIR] --> ESP[ESP32]
    CAM[Cámara IR] --> RPI[Raspberry Pi + YOLO]
    ESP -->|HTTP / MQTT| API[Django REST + Channels]
    RPI -->|Evento + imagen| API
    API --> DB[(MariaDB)]
    API --> REDIS[(Redis)]
    API -->|REST + WebSocket| WEB[React + Vite]
    API -->|Correo / notificaciones| USER[Usuario]
```

## 🧰 Tecnologías

- **Backend:** Python 3.11+, Django 5.2, Django REST Framework, JWT y Channels.
- **Frontend:** React 19, Vite 6, Zustand, Axios, Leaflet, Recharts y Lucide React.
- **Datos:** MariaDB 11, Redis y archivos multimedia.
- **IA/hardware:** YOLO, OpenCV, ESP32, MQTT y Raspberry Pi.
- **Documentación:** Swagger/OpenAPI.

## 🧭 Estado actual del prototipo

El flujo principal está implementado: un dispositivo reporta una lectura o una
imagen, el backend valida el dispositivo y la zona, procesa la detección,
guarda la evidencia y publica el evento al frontend mediante WebSocket.

Actualmente se incluyen:

- Lecturas PIR, temperatura, humedad, humedad del suelo y luz.
- Cámaras por zona y solicitud de capturas.
- Detección con YOLO y OpenCV, con imagen, clase, confianza y `bbox`.
- Dashboard con indicadores de las últimas 24 horas y gráficas por clase.
- Reportes PDF/CSV con filtros por tipo, zona y periodo.
- Reglas de disuasión por zona, con sirena, luz o ambas acciones.
- Notificaciones por usuario, preferencias y contador de no leídas.
- Revisión de detecciones y registro histórico de activaciones.

## 📦 Requisitos para otra máquina

Instalar previamente:

| Herramienta | Versión recomendada |
| --- | --- |
| Git | 2.40+ |
| Python | 3.11 o superior |
| Node.js | 18 LTS o superior |
| npm | 9+ |
| MariaDB | 10.11+ |
| Redis | 7+ |
| Docker Desktop | Opcional, recomendado |

Para el hardware se requiere además PlatformIO, un ESP32, una Raspberry Pi,
una cámara compatible y un broker MQTT.

## 🚀 Instalación rápida con Docker

```bash
git clone <URL_DEL_REPOSITORIO>
cd SIAAC
docker compose up -d --build
docker compose exec backend python manage.py migrate
docker compose exec backend python manage.py createsuperuser
```

Abrir en el navegador:

| Servicio | URL |
| --- | --- |
| Aplicación web | http://localhost:5173 |
| API | http://localhost:8000/api/v1/ |
| Swagger | http://localhost:8000/api/docs/ |
| Admin Django | http://localhost:8000/admin/ |
| Adminer | http://localhost:8081 |

Detener servicios:

```bash
docker compose down
```

> Docker inicia MariaDB, Redis, backend y frontend. Los datos se conservan en
> volúmenes Docker mientras no se eliminen manualmente.

## 🛠️ Instalación manual

### 1. Descargar el proyecto

```bash
git clone <URL_DEL_REPOSITORIO>
cd SIAAC
```

### 2. Preparar MariaDB y Redis

Crear la base de datos y el usuario configurados en `backend/.env`:

```sql
CREATE DATABASE siaac_db CHARACTER SET utf8mb4;
CREATE USER 'siaac_user'@'localhost' IDENTIFIED BY 'siaac_password';
GRANT ALL PRIVILEGES ON siaac_db.* TO 'siaac_user'@'localhost';
FLUSH PRIVILEGES;
```

Iniciar Redis en `127.0.0.1:6379`.

### 3. Preparar el backend

```bash
cd backend
python3 -m venv .venv
source .venv/bin/activate       # Windows: .venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
python manage.py migrate
python manage.py createsuperuser
python manage.py runserver 0.0.0.0:8000
```

### 4. Preparar el frontend

En otra terminal:

```bash
cd frontend
npm install
npm run dev -- --host 0.0.0.0
```

La aplicación estará disponible en `http://localhost:5173`.

### Variables principales

Las plantillas de configuración se encuentran en `backend/.env.example` y
`frontend/.env.example`. Como mínimo, configura la conexión a MariaDB, Redis,
`DJANGO_SECRET_KEY`, los orígenes permitidos y la ruta del modelo YOLO.
El frontend utiliza:

```env
VITE_API_URL=/api/v1
VITE_WS_URL=ws://localhost:8000
```

## ✉️ Configuración del correo

Editar `backend/.env`. Para Gmail se necesita activar la verificación en dos
pasos y crear una **contraseña de aplicación**:

```env
EMAIL_BACKEND=django.core.mail.backends.smtp.EmailBackend
EMAIL_HOST=smtp.gmail.com
EMAIL_PORT=587
EMAIL_USE_TLS=True
EMAIL_USE_SSL=False
EMAIL_HOST_USER=tu-cuenta@gmail.com
EMAIL_HOST_PASSWORD=tu-contraseña-de-aplicacion-sin-espacios
DEFAULT_FROM_EMAIL=tu-cuenta@gmail.com
```

Reiniciar Django después de cambiar el archivo. En desarrollo también puede
usarse:

```env
EMAIL_BACKEND=django.core.mail.backends.console.EmailBackend
```

En ese caso el código OTP aparece en la terminal del backend. **Nunca subas
`.env` ni contraseñas reales al repositorio.**

## 🔐 Flujo de autenticación

1. El usuario se registra con nombre, correo y contraseña.
2. SIAAC envía un código OTP de 6 dígitos.
3. El usuario verifica su correo y activa la cuenta.
4. Puede iniciar sesión con JWT.
5. Si tiene segundo factor activo, recibe un segundo código por correo.

También están disponibles la recuperación de contraseña por OTP, el reenvío de
códigos, expiración en 10 minutos y bloqueo después de 5 intentos fallidos.

## 🧩 Módulos

| Módulo | Funcionalidad |
| --- | --- |
| Autenticación | Registro, correo, JWT, sesiones, roles, recuperación y 2FA |
| Cultivos | Cultivos, zonas, estados y responsables |
| Monitoreo | Cámaras, lecturas y WebSocket |
| Reportes | Dashboard, reportes PDF y CSV |
| Disuasión | Reglas, activaciones y MQTT |
| Notificaciones | Bandeja, preferencias y eventos en tiempo real |
| Detección | Dispositivos, modelos YOLO y eventos con evidencia |

Roles disponibles: `ADMIN`, `OPERATOR` y `VIEWER`.

## 🔌 API y tiempo real

La API está versionada bajo `/api/v1/` y cuenta con documentación Swagger en
`/api/docs/`. Algunos recursos principales son:

| Recurso | Función |
| --- | --- |
| `/auth/` | Registro, verificación, login JWT, perfil y sesiones |
| `/crops/crops/` y `/crops/zones/` | Cultivos, zonas y responsables |
| `/monitoring/` | Lecturas, cámaras y capturas |
| `/detection/` | Dispositivos, modelos y eventos con evidencia |
| `/reports/` | Dashboard y reportes PDF/CSV |
| `/disuasion/` | Reglas y activaciones MQTT |
| `/notifications/` | Bandeja, preferencias y notificaciones |

Los canales WebSocket disponibles incluyen:

```text
ws://localhost:8000/ws/monitoring/
ws://localhost:8000/ws/monitoring/zones/<zone_id>/
ws://localhost:8000/ws/notifications/
```

## 🗂️ Estructura

```text
SIAAC/
├── backend/       # API Django, autenticación, IA y WebSocket
├── frontend/      # Aplicación React
├── database/      # Esquema, seed y modelo entidad-relación
├── hardware/      # ESP32 y Raspberry Pi
├── docs/          # Arquitectura, módulos y configuración
├── deploy/        # Configuración Nginx
├── docker-compose.yml
└── Makefile
```

## 📡 Hardware

El nodo ESP32 integra un PIR, una sirena y una luz mediante relés. Se conecta
por WiFi, reporta lecturas y heartbeat al backend, y escucha comandos MQTT en
`siaac/zones/<zona>/commands`. La Raspberry Pi utiliza una cámara IR-CUT para
capturar imágenes, ejecutar YOLO localmente cuando corresponde y enviar
eventos al backend.

Para conocer el cableado y la lista de materiales consulta:

- [Hardware del prototipo](hardware/README.md)
- [Configuración y firmware ESP32](hardware/esp32/README.md)
- [Cableado ESP32](hardware/esp32/docs/wiring.md)
- [Servicio de Raspberry Pi](hardware/raspberry_pi/README.md)

## ✅ Pruebas y comandos útiles

```bash
# Backend
cd backend
.venv/bin/pytest -q

# Frontend
cd frontend
npm run build
npm run lint
```

Desde la raíz también se pueden utilizar:

```bash
make install      # Instala backend y frontend
make migrate      # Ejecuta migraciones
make test         # Ejecuta pruebas
make docker-up    # Inicia Docker
make docker-down  # Detiene Docker
```

El firmware se compila desde `hardware/esp32/firmware` con PlatformIO:

```bash
pio run
pio run --target upload
pio device monitor
```

## 📚 Documentación

- [Arquitectura](docs/architecture.md)
- [Módulos](docs/modules.md)
- [Referencia de API](docs/api.md)
- [Configuración de autenticación y correo](docs/configuracion-autenticacion-correo.md)
- [Cableado ESP32](hardware/esp32/docs/wiring.md)
- [Raspberry Pi](hardware/raspberry_pi/README.md)
- [Base de datos](database/README.md)

## 🔒 Buenas prácticas

- Cambiar `DJANGO_SECRET_KEY` y credenciales de base de datos.
- No versionar `.env`, tokens, contraseñas ni pesos privados de IA.
- Usar `config.settings.production` en producción.
- Configurar HTTPS, dominios permitidos y correo transaccional.
- Cambiar las claves de ejemplo del ESP32 y Raspberry Pi.
- No subir capturas, resultados de validación ni archivos generados en `media/`.

## 📄 Licencia

Proyecto académico y de prototipo. Definir la licencia final según la
institución o el cliente.
