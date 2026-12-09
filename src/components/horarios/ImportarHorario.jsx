import { useRef, useState } from 'react'
import { FileUp, FileText, Type, Wand2, Lock } from 'lucide-react'
import { Aviso, Boton, Modal, claseInput } from '../ui.jsx'
import { DIAS, duracionTexto, minAHora, cx } from '../../lib/utils.js'
import { parsearTexto } from '../../lib/parser.js'
import Grupos from './Grupos.jsx'

const EJEMPLO = `Matemáticas 2h Lun Mié Vie
Inglés 1:30 h, 2 veces por semana
Física lunes y jueves 8:00-10:00
Turno L-V 15:00 a 19:00
Comida 14:00-15:00

Martes
9:00 - 11:00 Química`

/**
 * Importa actividades desde un .docx, .pdf, .txt o texto escrito.
 * Muestra una vista previa editable antes de agregarlas.
 */
export default function ImportarHorario({ abierto, alCerrar, alConfirmar }) {
  const [pestana, setPestana] = useState('archivo')
  const [texto, setTexto] = useState('')
  const [archivo, setArchivo] = useState(null)
  const [resultado, setResultado] = useState(null)
  const [seleccion, setSeleccion] = useState({})
  const [reemplazar, setReemplazar] = useState(false)
  const [error, setError] = useState('')
  const [procesando, setProcesando] = useState(false)
  const inputRef = useRef(null)

  function reiniciar() {
    setResultado(null)
    setError('')
    setArchivo(null)
    setTexto('')
  }

  async function analizar() {
    setError('')
    setProcesando(true)
    try {
      let r
      if (pestana === 'archivo') {
        if (!archivo) throw new Error('Selecciona un archivo primero.')
        const { importarArchivo } = await import('../../lib/importadores.js')
        r = await importarArchivo(archivo)
      } else {
        if (!texto.trim()) throw new Error('Escribe o pega tu horario.')
        r = parsearTexto(texto)
        if (!r.actividades.length && !r.bloqueos.length) throw new Error('No se reconoció ninguna actividad. Usa una línea por actividad.')
      }
      setResultado(r)
      setSeleccion(Object.fromEntries([...r.actividades.map((_, i) => [`a${i}`, true]), ...r.bloqueos.map((_, i) => [`b${i}`, true])]))
    } catch (e) {
      console.error(e)
      setError(e.message || 'No se pudo leer el archivo.')
    } finally {
      setProcesando(false)
    }
  }

  function editarActividad(i, cambios) {
    setResultado((r) => ({ ...r, actividades: r.actividades.map((a, k) => (k === i ? { ...a, ...cambios } : a)) }))
  }

  async function confirmar() {
    setProcesando(true)
    await alConfirmar({
      actividades: resultado.actividades.filter((_, i) => seleccion[`a${i}`]),
      bloqueos: resultado.bloqueos.filter((_, i) => seleccion[`b${i}`]),
      reemplazar,
    })
    setProcesando(false)
    reiniciar()
  }

  const cerrar = () => {
    reiniciar()
    alCerrar()
  }

  return (
    <Modal abierto={abierto} alCerrar={cerrar} titulo="Importar horario" ancho="max-w-2xl">
      {!resultado ? (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1">
            {[
              ['archivo', 'Archivo', FileUp],
              ['texto', 'Escribirlo', Type],
            ].map(([id, etiqueta, Icono]) => (
              <button
                key={id}
                onClick={() => setPestana(id)}
                className={cx('flex items-center justify-center gap-2 rounded-lg py-2 text-sm font-medium', pestana === id ? 'bg-white shadow-sm' : 'text-slate-500')}
              >
                <Icono className="size-4" /> {etiqueta}
              </button>
            ))}
          </div>

          {pestana === 'archivo' ? (
            <button
              type="button"
              onClick={() => inputRef.current?.click()}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault()
                if (e.dataTransfer.files[0]) setArchivo(e.dataTransfer.files[0])
              }}
              className="flex w-full flex-col items-center gap-2 rounded-2xl border-2 border-dashed border-slate-200 px-4 py-10 text-center hover:border-marca-500 hover:bg-marca-50/40"
            >
              <FileText className="size-8 text-marca-700" />
              {archivo ? (
                <span className="text-sm font-medium">{archivo.name}</span>
              ) : (
                <>
                  <span className="text-sm font-medium">Toca para elegir o arrastra tu archivo</span>
                  <span className="text-xs text-slate-500">Word (.docx), PDF o texto (.txt). Funciona con tablas de horario (días en columnas, horas en filas) o listas.</span>
                </>
              )}
              <input
                ref={inputRef}
                type="file"
                accept=".docx,.pdf,.txt,.md,.csv"
                className="hidden"
                onChange={(e) => setArchivo(e.target.files?.[0] ?? null)}
              />
            </button>
          ) : (
            <div>
              <textarea
                className={cx(claseInput, 'h-52 font-mono text-sm')}
                value={texto}
                onChange={(e) => setTexto(e.target.value)}
                placeholder={EJEMPLO}
              />
              <p className="mt-1.5 text-xs text-slate-500">
                Una actividad por línea. Indica duración (<b>2h</b>, <b>90 min</b>), días (<b>Lun Mié</b>, <b>L-V</b>), veces por semana o una hora fija (<b>8:00-10:00</b>). Las palabras <i>comida, descanso, receso</i> se toman como bloqueos.
                {!texto && (
                  <button type="button" onClick={() => setTexto(EJEMPLO)} className="ml-1 font-medium text-marca-700 hover:underline">Usar ejemplo</button>
                )}
              </p>
            </div>
          )}

          {error && <Aviso tipo="error">{error}</Aviso>}
          <div className="flex justify-end">
            <Boton icono={Wand2} onClick={analizar} cargando={procesando}>Analizar</Boton>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <Aviso tipo="ok">
            Se detectaron {resultado.actividades.length} actividades y {resultado.bloqueos.length} bloqueos. Revisa y ajusta antes de agregarlas.
          </Aviso>

          <ul className="space-y-2">
            {resultado.actividades.map((a, i) => (
              <li key={i} className="flex items-start gap-3 rounded-xl ring-1 ring-slate-200 p-3">
                <input type="checkbox" className="mt-2 size-4 accent-marca-700" checked={!!seleccion[`a${i}`]} onChange={(e) => setSeleccion({ ...seleccion, [`a${i}`]: e.target.checked })} />
                <input type="color" value={a.color} onChange={(e) => editarActividad(i, { color: e.target.value })} className="mt-1 size-7 shrink-0 cursor-pointer rounded-full border-0 bg-transparent p-0" />
                <div className="min-w-0 flex-1">
                  <input className="w-full rounded-lg px-1 py-0.5 font-medium outline-none focus:bg-slate-50" value={a.nombre} onChange={(e) => editarActividad(i, { nombre: e.target.value })} />
                  {a.grupos?.length > 0 && (
                    <div className="px-1">
                      <p className="text-xs text-slate-500">{a.grupos.length > 1 ? `${a.grupos.length} grupos: el generador elige el que mejor encaje` : 'Hora fija, el día lo elige el generador'}</p>
                      <Grupos grupos={a.grupos} onQuitar={(g) => editarActividad(i, { grupos: a.grupos.filter((_, k) => k !== g) })} />
                    </div>
                  )}
                  <p className={cx('px-1 text-xs text-slate-500', a.grupos?.length && 'hidden')}>
                    {a.horarios_fijos.length ? (
                      <span className="inline-flex flex-wrap items-center gap-x-2">
                        <Lock className="size-3" />
                        {a.horarios_fijos.map((f) => `${DIAS[f.dia]} ${minAHora(f.inicio)}–${minAHora(f.fin)}`).join(' · ')}
                      </span>
                    ) : (
                      <>
                        {duracionTexto(a.duracion_min)} × {a.sesiones} vez/semana · {a.dias_permitidos.map((d) => DIAS[d]).join(', ')}
                      </>
                    )}
                  </p>
                </div>
              </li>
            ))}
            {resultado.bloqueos.map((b, i) => (
              <li key={`b${i}`} className="flex items-center gap-3 rounded-xl bg-slate-50 p-3 text-sm">
                <input type="checkbox" className="size-4 accent-marca-700" checked={!!seleccion[`b${i}`]} onChange={(e) => setSeleccion({ ...seleccion, [`b${i}`]: e.target.checked })} />
                <span className="font-medium">Bloqueo: {b.nombre}</span>
                <span className="text-slate-500">
                  {minAHora(b.inicio)}–{minAHora(b.fin)} · {b.dias.map((d) => DIAS[d]).join(', ')}
                </span>
              </li>
            ))}
          </ul>

          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" className="size-4 accent-marca-700" checked={reemplazar} onChange={(e) => setReemplazar(e.target.checked)} />
            Reemplazar mis actividades actuales
          </label>

          <div className="flex justify-between gap-2">
            <Boton variante="secundario" onClick={() => setResultado(null)}>Volver</Boton>
            <Boton onClick={confirmar} cargando={procesando} disabled={!Object.values(seleccion).some(Boolean)}>Agregar al horario</Boton>
          </div>
        </div>
      )}
    </Modal>
  )
}
