# Frasy

**Aprende un idioma con lo que ya ves, juegas y conversas. Los subtítulos y la traducción en vivo corren en tu propio dispositivo.**

[English](README.md) · [Português](README.pt-BR.md) · Español · [Français](README.fr.md) · [中文](README.zh-CN.md)

[![CI](https://github.com/GuilhermeLVL/babel-play/actions/workflows/ci.yml/badge.svg)](https://github.com/GuilhermeLVL/babel-play/actions/workflows/ci.yml)
[![Seguridad](https://github.com/GuilhermeLVL/babel-play/actions/workflows/seguranca.yml/badge.svg)](https://github.com/GuilhermeLVL/babel-play/actions/workflows/seguranca.yml)
[![Licencia: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE)

![La pantalla de juegos de Frasy, con el juego de memoria elegido y otros juegos hechos con las palabras de la propia persona](docs/readme/games.webp)

_La pantalla de juegos. Cada carta viene de palabras que la persona oyó o guardó._

**[Abrir Frasy en frasy.com.br](https://frasy.com.br)** · [Ver en el portafolio](https://full-stack-ai-portfolio.vercel.app/projects?p=frasy) · [Caso de estudio](https://full-stack-ai-portfolio.vercel.app/case-study/babel-play) · [Documentación](docs/README.md)

Hecho con TypeScript, React, WebGPU, ONNX Runtime, Express, Postgres, Supabase y Cloudflare Workers.

> El producto se llama Frasy. Nació de un proyecto anterior, Babel Play, y el repositorio conserva ese nombre.

## El problema

Los cursos de idiomas usan frases hechas. Mucha gente lo deja porque el contenido no tiene que ver con su vida, mientras pasa horas cada semana con vídeos, juegos y llamadas en el idioma que quiere aprender.

Frasy es para quien aprende con eso. Convierte lo que oyes en subtítulos, después en vocabulario, y trae cada palabra de vuelta el día adecuado.

## Cómo funciona

1. **Elige de dónde viene el sonido**: una pestaña del navegador, el audio del sistema o el micrófono.
2. **Sigue leyendo.** Los subtítulos y la traducción aparecen mientras la gente habla, en una ventana que puede flotar sobre el vídeo.
3. **Guarda una palabra** con un toque. Conserva la frase de la que salió.
4. **Juega.** Hay 22 juegos cortos, y usan tus palabras.
5. **Repasa.** El algoritmo FSRS decide cuándo vuelve cada palabra.

También puedes leer libros, importar mazos de Anki y subtítulos, o poner a dos personas de idiomas distintos delante del mismo dispositivo con el intérprete.

|                                                                                              |                                                                                           |
| :------------------------------------------------------------------------------------------: | :---------------------------------------------------------------------------------------: |
| ![Pantalla inicial con una onda de sonido y las acciones principales](docs/readme/home.webp) | ![La biblioteca, con Alicia en el país de las maravillas abierta](docs/readme/books.webp) |

## Arquitectura

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/readme/architecture.es-dark.svg">
  <img alt="Dentro del dispositivo: el sonido pasa por detección de voz, voz a texto y traducción, se convierte en subtítulos, y después en palabras, juegos y repaso. Fuera: la IA en la nube, solo con permiso, y un servidor que decide cuentas, planes y cuotas." src="docs/readme/architecture.es.svg">
</picture>

El mismo servidor Express corre en Cloudflare Workers, con Postgres en Supabase y medios en R2, o en tu máquina con Docker.

## Decisiones de diseño

| Decisión                                               | Por qué                                                                                                                                             | Qué cuesta                                                     |
| :----------------------------------------------------- | :-------------------------------------------------------------------------------------------------------------------------------------------------- | :------------------------------------------------------------- |
| Los modelos corren primero en el dispositivo           | El audio puede quedarse en el ordenador, y cada hora de subtítulos no cuesta nada de servir.                                                        | Descargas grandes, y la calidad depende de la máquina.         |
| El modelo cambia según el idioma y el dispositivo      | Un único Whisper pequeño era débil fuera del inglés. Ahora un enrutador elige entre Parakeet, Whisper y Moonshine.                                  | Más caminos que probar.                                        |
| La nube pide permiso, y el texto parcial nunca va allí | Un subtítulo en curso cambia cada segundo. Enviarlo costaría dinero y expondría más de lo necesario.                                                | La línea en vivo está menos pulida que la final.               |
| Sin cuenta, responde un servidor en memoria            | Las pantallas llaman a la misma API en los dos casos. IndexedDB guarda los datos y nada va al servidor de Frasy.                                    | Dos versiones de cada ruta, que las pruebas mantienen iguales. |
| El plan se decide solo en el servidor                  | Un cliente se puede alterar. Solo muestra lo que el servidor concedió.                                                                              | Las funciones de pago requieren conexión.                      |
| Cloudflare Workers y Postgres                          | Costo fijo bajo y vuelta a la versión anterior en segundos. El registro está en el [ADR 0015](docs/adr/0015-cloudflare-workers-no-lugar-do-fly.md). | El paquete tiene un límite de tamaño, que la CI comprueba.     |

Las demás decisiones están en [docs/adr/](docs/adr).

## Patrones en el código

| Patrón                                        | Dónde                                                                                                                     |
| :-------------------------------------------- | :------------------------------------------------------------------------------------------------------------------------ |
| Núcleo puro, sin DOM y sin red                | [`src/core/`](src/core)                                                                                                   |
| Puertos y adaptadores para voz y traducción   | [`src/gateway/adapters/`](src/gateway/adapters)                                                                           |
| Enrutamiento como función pura                | [`src/gateway/sttRouter.ts`](src/gateway/sttRouter.ts), [`roteadorDeTraducao.ts`](src/core/harness/roteadorDeTraducao.ts) |
| Respaldo con circuit breaker y presupuesto    | [`src/core/gateway/`](src/core/gateway), [`src/core/robustness.ts`](src/core/robustness.ts)                               |
| Un único punto de salida para cada petición   | [`src/data/funil.ts`](src/data/funil.ts)                                                                                  |
| Reglas de arquitectura exigidas por un linter | [`audit/rules/ast-grep/`](audit/rules/ast-grep)                                                                           |
| Planes, límites y precios en una sola tabla   | [`src/core/planos.ts`](src/core/planos.ts)                                                                                |

## Dónde hay IA y dónde hay reglas

**La IA** separa voz de silencio, escribe lo que se dijo, traduce y lee texto en voz alta. Los modelos en la nube son opcionales. Pasan por OpenRouter sin retención de datos, y solo con permiso.

**El código** decide qué modelo corre, rechaza una transcripción o traducción que parece mala, elige qué entra en cada juego, programa los repasos y controla cuentas, cuotas y pagos.

## Cómo se midió

Errores por palabra en portugués y español, con las mismas frases grabadas del conjunto FLEURS ([método y límites](docs/specs/2026-10-23-modelos-no-aparelho.md), en portugués):

| En el dispositivo | Portugués, 100 frases | Español, 50 frases | Descarga |
| :---------------- | --------------------: | -----------------: | -------: |
| Parakeet v3       |                  5,8% |               4,3% |   672 MB |
| Whisper base      |                 18,8% |              15,3% |    80 MB |

Se midió en un Mac M5 Pro, en octubre de 2026. Parakeet usa cerca del doble de memoria, así que la app pregunta antes de descargarlo.

- La CI ejecuta más de 1.700 archivos de prueba: unidad, integración con un Postgres real y navegador con Playwright.
- También comprueba tipos, tamaño del paquete, carga, migraciones, traducciones y reglas de arquitectura.
- Un segundo flujo busca vulnerabilidades, secretos filtrados y dependencias inseguras.

## Cómo ejecutarlo

Necesitas Node 22.3 o más reciente.

```bash
npm install            # también copia los archivos de detección de voz a public/
cp .env.example .env   # los modelos en el dispositivo no piden clave de API
npm run dev:local      # http://localhost:3100, con el inicio de sesión apagado
```

Ábrelo por `localhost`, porque el navegador solo permite los modelos en un contexto seguro.

| Comando                              | Qué hace                                                  |
| :----------------------------------- | :-------------------------------------------------------- |
| `npm test`                           | Pruebas de unidad e integración                           |
| `npm run test:e2e`                   | Pruebas en el navegador                                   |
| `npm run lint` y `npm run typecheck` | Comprobaciones estáticas                                  |
| `npm run build`                      | Build de producción                                       |
| `npm run vitrine`                    | La versión pública con inicio de sesión y cobro ficticios |

Para alojarlo tú mismo con Docker, mira [docs/deploy.md](docs/deploy.md).

## Límites conocidos

- Funciona mejor en un ordenador con Chrome o Edge. Capturar el audio del sistema depende del navegador y del sistema operativo.
- El primer uso de cada modelo es una descarga.
- La traducción en el dispositivo cubre algunos pares de idiomas. Los demás dependen de la nube o del traductor del propio navegador.
- Algunos dispositivos no pueden ejecutar uno de los modelos de traducción. La app pasa al siguiente.
- La mayoría de los documentos internos está en portugués.

## Estructura del proyecto

```text
src/core/         reglas de estudio, juegos, planes y enrutamiento
src/gateway/      modelos de voz y traducción
src/data/         peticiones, y el servidor en memoria de quien no tiene cuenta
src/components/   interfaz en React
server/           API en Express, cobros e IA en la nube
extensao/         extensión de navegador para subtítulos
worker.ts         entrada de Cloudflare Workers
openspec/         especificaciones
docs/             decisiones, operación, auditorías y registros de privacidad
```

## Contribuir, seguridad y licencia

Lee [CONTRIBUTING.md](CONTRIBUTING.md) y el [código de conducta](CODE_OF_CONDUCT.md). Informa de una vulnerabilidad en privado, como explica [SECURITY.md](SECURITY.md). Las fuentes de datos y sus licencias están en [docs/FONTES.md](docs/FONTES.md).

[MIT](LICENSE). Hecho por [Guilherme Pinheiro de Oliveira](https://full-stack-ai-portfolio.vercel.app/).
