# Cuadra

Aplicación web *mobile-first* (React + Vite + Tailwind + Supabase) con dos módulos:

- **Generador automático de horarios**: agrega actividades a mano o **impórtalas desde Word (.docx), PDF o texto escrito**. Cuadra las acomoda en la semana sin empalmes, respeta las franjas bloqueadas y puede minimizar las horas muertas. Puedes guardar varios horarios y exportarlos a PNG o PDF.
- **Registro de gastos mensual** en MXN, con presupuesto, barra de avance y gráfica por categoría.

## Puesta en marcha

1. Crea un proyecto en [supabase.com](https://supabase.com).
2. En **SQL Editor** ejecuta `schema.sql`. Crea las tablas con RLS.
3. Copia `.env.example` a `.env` y pon tus valores, que están en *Project Settings → API*:
   ```
   VITE_SUPABASE_URL=https://xxxx.supabase.co
   VITE_SUPABASE_ANON_KEY=eyJ...
   ```
4. Corre la app:
   ```bash
   npm install
   npm run dev
   ```

> Si quieres entrar justo después de registrarte, desactiva *Confirm email* en *Authentication → Providers → Email*. Si lo dejas activo, cada cuenta nueva tiene que confirmar su correo primero.

## Importar horarios

| Fuente | Qué entiende |
|---|---|
| **.docx** | Tablas con los días en columnas y las horas en filas, celdas combinadas incluidas. El texto suelto lo lee línea por línea. |
| **.pdf** | PDFs con texto seleccionable. La tabla se reconstruye a partir de la posición del texto. Los PDFs escaneados no sirven. |
| **Texto / .txt** | Una actividad por línea. |

Ejemplos de texto:

```
Matemáticas 2h Lun Mié Vie          → 3 sesiones de 2 h, en esos días
Inglés 1:30 h, 2 veces por semana   → 2 sesiones flexibles
Física lunes y jueves 8:00-10:00    → horario fijo
Turno L-V 15:00 a 19:00             → turno fijo de lunes a viernes
Comida 14:00-15:00                  → franja bloqueada
Martes                              → las líneas siguientes son del martes
9:00 - 11:00 Química
```

Antes de agregar las actividades verás una vista previa. Ahí puedes editar nombres y colores o desmarcar lo que no quieras.

## Algoritmo del generador (`src/lib/scheduler.js`)

1. Coloca primero los bloques con **horario fijo** y marca los conflictos que encuentre.
2. Las sesiones flexibles van de la más restringida a la menos: primero las que tienen menos días permitidos, y entre ellas las de mayor duración.
3. Cada sesión ocupa el hueco válido de menor costo. Un hueco es válido si no se empalma con nada, no cae en una franja bloqueada y está en un día permitido. El costo penaliza:
   - repetir la misma materia el mismo día;
   - con **minimizar huecos**: las horas muertas que agrega;
   - sin esa opción: la carga del día, para repartir mejor.
4. Repite el proceso 80 veces con órdenes aleatorios (con semilla fija) y se queda con el mejor resultado.

## Android (Capacitor)

El proyecto ya trae `capacitor.config.json` con `appId: com.cuadra.app`, `base: './'` y `HashRouter`.

```bash
npm run android:add    # solo la primera vez: crea la carpeta android/
npm run android:sync   # después de cada cambio
npm run android:open   # abre Android Studio → Build → Build APK
```

Requiere Android Studio y el SDK de Android.

## Estructura

```
schema.sql                 Tablas + RLS
src/lib/parser.js          Interpreta texto y tablas → actividades/bloqueos
src/lib/importadores.js    Lectura de .docx (mammoth) y .pdf (pdf.js)
src/lib/scheduler.js       Algoritmo de acomodo
src/lib/exportar.js        Exportación PNG/PDF
src/pages/Horarios.jsx     Módulo 1
src/pages/Gastos.jsx       Módulo 2
src/components/…           UI (layout, formularios, cuadrícula, gráfica)
```
