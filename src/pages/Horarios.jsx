import { useCallback, useEffect, useRef, useState } from 'react'
import {
  Plus, Upload, Sparkles, Save, Image as ImageIcon, FileDown, Pencil, Trash2, Lock, FolderOpen, Settings2,
} from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { useAuth } from '../context/AuthContext.jsx'
import { generarHorario } from '../lib/scheduler.js'
import { exportarImagen, exportarPdf } from '../lib/exportar.js'
import { DIAS, colorSiguiente, duracionTexto, horaAMin, minAHora } from '../lib/utils.js'
import { Aviso, Boton, Campo, Cargando, Modal, Tarjeta, claseInput } from '../components/ui.jsx'
import ActividadForm, { ListaFranjas } from '../components/horarios/ActividadForm.jsx'
import ImportarHorario from '../components/horarios/ImportarHorario.jsx'
import VistaHorario, { Cuadricula } from '../components/horarios/VistaHorario.jsx'

const PREFS_DEFECTO = { hora_inicio: 420, hora_fin: 1320, minimizar_huecos: true, bloqueos: [] }
const CAMPOS_ACT = ['nombre', 'color', 'duracion_min', 'sesiones', 'dias_permitidos', 'franjas_bloqueadas', 'horarios_fijos', 'grupos']
const soloCampos = (a) => Object.fromEntries(CAMPOS_ACT.map((k) => [k, a[k] ?? (k === 'grupos' ? [] : a[k])]))

export default function Horarios() {
  const { usuario } = useAuth()
  const [actividades, setActividades] = useState([])
  const [prefs, setPrefs] = useState(PREFS_DEFECTO)
  const [guardados, setGuardados] = useState([])
  const [resultado, setResultado] = useState(null) // { bloques, noColocadas, conflictos, horasMuertas, nombre?, bloqueos }
  const [cargando, setCargando] = useState(true)
  const [error, setError] = useState('')
  const [aviso, setAviso] = useState('')

  const [editando, setEditando] = useState(null) // null | {} | actividad
  const [importando, setImportando] = useState(false)
  const [guardando, setGuardando] = useState(false)
  const [nombreHorario, setNombreHorario] = useState('')
  const [verGuardados, setVerGuardados] = useState(false)
  const [exportando, setExportando] = useState('')
  const exportRef = useRef(null)
  const prefsListas = useRef(false)

  // ---------- carga inicial ----------
  useEffect(() => {
    ;(async () => {
      const [acts, pref, hs] = await Promise.all([
        supabase.from('actividades').select('*').order('created_at'),
        supabase.from('preferencias_horario').select('*').maybeSingle(),
        supabase.from('horarios_guardados').select('id,nombre,created_at,bloques,configuracion').order('created_at', { ascending: false }),
      ])
      const err = acts.error || pref.error || hs.error
      if (err) setError(`No se pudieron cargar los datos: ${err.message}. ¿Ejecutaste schema.sql?`)
      setActividades(acts.data ?? [])
      if (pref.data) setPrefs({ ...PREFS_DEFECTO, ...pref.data })
      setGuardados(hs.data ?? [])
      setCargando(false)
      prefsListas.current = true
    })()
  }, [])

  // ---------- guardar preferencias (con retardo) ----------
  useEffect(() => {
    if (!prefsListas.current) return
    const t = setTimeout(() => {
      const { hora_inicio, hora_fin, minimizar_huecos, bloqueos } = prefs
      supabase
        .from('preferencias_horario')
        .upsert({ user_id: usuario.id, hora_inicio, hora_fin, minimizar_huecos, bloqueos, updated_at: new Date().toISOString() })
        .then(({ error }) => error && setError(error.message))
    }, 700)
    return () => clearTimeout(t)
  }, [prefs, usuario.id])

  const flash = (msg) => {
    setAviso(msg)
    setTimeout(() => setAviso(''), 3000)
  }

  // ---------- CRUD de actividades ----------
  async function guardarActividad(a) {
    setError('')
    const datos = soloCampos(a)
    const q = a.id
      ? supabase.from('actividades').update(datos).eq('id', a.id).select().single()
      : supabase.from('actividades').insert(datos).select().single()
    const { data, error } = await q
    if (error) return setError(error.message)
    setActividades((prev) => (a.id ? prev.map((x) => (x.id === a.id ? data : x)) : [...prev, data]))
    setEditando(null)
  }

  async function borrarActividad(id) {
    if (!confirm('¿Eliminar esta actividad?')) return
    const { error } = await supabase.from('actividades').delete().eq('id', id)
    if (error) return setError(error.message)
    setActividades((prev) => prev.filter((a) => a.id !== id))
  }

  async function confirmarImportacion({ actividades: nuevas, bloqueos, reemplazar }) {
    setError('')
    if (reemplazar && actividades.length) {
      const { error } = await supabase.from('actividades').delete().in('id', actividades.map((a) => a.id))
      if (error) return setError(error.message)
    }
    let insertadas = []
    if (nuevas.length) {
      const { data, error } = await supabase.from('actividades').insert(nuevas.map(soloCampos)).select()
      if (error) return setError(error.message)
      insertadas = data
    }
    setActividades((prev) => [...(reemplazar ? [] : prev), ...insertadas])
    if (bloqueos.length) {
      setPrefs((p) => {
        const existentes = reemplazar ? [] : p.bloqueos
        const nuevosB = bloqueos.filter((b) => !existentes.some((e) => e.inicio === b.inicio && e.fin === b.fin && e.nombre === b.nombre))
        return { ...p, bloqueos: [...existentes, ...nuevosB] }
      })
    }
    setImportando(false)
    flash(`Se agregaron ${insertadas.length} actividades${bloqueos.length ? ` y ${bloqueos.length} bloqueos` : ''}.`)
  }

  // ---------- generar ----------
  const generar = useCallback(() => {
    if (!actividades.length) return setError('Agrega al menos una actividad.')
    if (prefs.hora_fin <= prefs.hora_inicio) return setError('La hora de fin debe ser posterior a la de inicio.')
    setError('')
    const r = generarHorario(actividades, {
      horaInicio: prefs.hora_inicio,
      horaFin: prefs.hora_fin,
      bloqueos: prefs.bloqueos,
      minimizarHuecos: prefs.minimizar_huecos,
    })
    setResultado({ ...r, bloqueos: prefs.bloqueos, nombre: '' })
  }, [actividades, prefs])

  // ---------- guardar / cargar horarios ----------
  async function guardarHorario(e) {
    e.preventDefault()
    const { data, error } = await supabase
      .from('horarios_guardados')
      .insert({
        nombre: nombreHorario.trim() || 'Mi horario',
        bloques: resultado.bloques,
        configuracion: { ...prefs, actividades: actividades.map(soloCampos), horasMuertas: resultado.horasMuertas, gruposElegidos: resultado.gruposElegidos ?? [] },
      })
      .select()
      .single()
    if (error) return setError(error.message)
    setGuardados((g) => [data, ...g])
    setResultado((r) => ({ ...r, nombre: data.nombre }))
    setGuardando(false)
    setNombreHorario('')
    flash('Horario guardado.')
  }

  function abrirGuardado(h) {
    setResultado({
      bloques: h.bloques,
      bloqueos: h.configuracion?.bloqueos ?? [],
      gruposElegidos: h.configuracion?.gruposElegidos ?? [],
      horasMuertas: h.configuracion?.horasMuertas ?? 0,
      noColocadas: [],
      conflictos: [],
      nombre: h.nombre,
    })
    setVerGuardados(false)
  }

  async function borrarGuardado(id) {
    if (!confirm('¿Eliminar este horario guardado?')) return
    const { error } = await supabase.from('horarios_guardados').delete().eq('id', id)
    if (error) return setError(error.message)
    setGuardados((g) => g.filter((h) => h.id !== id))
  }

  async function exportar(tipo) {
    setExportando(tipo)
    try {
      const nombre = resultado.nombre || 'horario'
      if (tipo === 'png') await exportarImagen(exportRef.current, nombre)
      else await exportarPdf(exportRef.current, nombre)
    } catch (e) {
      setError(`No se pudo exportar: ${e.message}`)
    }
    setExportando('')
  }

  if (cargando) return <Cargando />

  const minutosSemana = resultado?.bloques.reduce((s, b) => s + b.fin - b.inicio, 0) ?? 0

  return (
    <div className="space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Generador de horarios</h1>
          <p className="text-sm text-slate-500">Agrega o importa tus materias/turnos y Cuadra los acomoda sin empalmes.</p>
        </div>
        <Boton variante="secundario" icono={FolderOpen} onClick={() => setVerGuardados(true)}>
          Guardados ({guardados.length})
        </Boton>
      </header>

      {error && <Aviso tipo="error">{error}</Aviso>}
      {aviso && <Aviso tipo="ok">{aviso}</Aviso>}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_320px]">
        {/* Actividades */}
        <Tarjeta>
          <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-semibold">Actividades ({actividades.length})</h2>
            <div className="flex gap-2">
              <Boton variante="secundario" icono={Upload} onClick={() => setImportando(true)} className="px-3">
                Importar
              </Boton>
              <Boton icono={Plus} onClick={() => setEditando({})} className="px-3">
                Agregar
              </Boton>
            </div>
          </div>

          {!actividades.length ? (
            <div className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-500">
              Aún no hay actividades. Agrégalas una por una o <button className="font-medium text-marca-700 hover:underline" onClick={() => setImportando(true)}>importa tu horario</button> desde Word, PDF o texto.
            </div>
          ) : (
            <ul className="divide-y divide-slate-100">
              {actividades.map((a) => (
                <li key={a.id} className="flex items-center gap-3 py-2.5">
                  <span className="size-3 shrink-0 rounded-full" style={{ background: a.color }} />
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium">{a.nombre}</p>
                    <p className="truncate text-xs text-slate-500">
                      {a.grupos?.length ? (
                        `${a.grupos.length} grupos · el generador elige el que mejor encaje`
                      ) : a.horarios_fijos?.length ? (
                        <>
                          <Lock className="mr-1 inline size-3" />
                          {a.horarios_fijos.map((f) => `${DIAS[f.dia]} ${minAHora(f.inicio)}`).join(' · ')}
                        </>
                      ) : (
                        `${duracionTexto(a.duracion_min)} × ${a.sesiones} · ${a.dias_permitidos.map((d) => DIAS[d]).join(' ')}`
                      )}
                    </p>
                  </div>
                  <button onClick={() => setEditando(a)} className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-700" aria-label="Editar">
                    <Pencil className="size-4" />
                  </button>
                  <button onClick={() => borrarActividad(a.id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Eliminar">
                    <Trash2 className="size-4" />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </Tarjeta>

        {/* Preferencias */}
        <Tarjeta className="space-y-4">
          <h2 className="flex items-center gap-2 font-semibold">
            <Settings2 className="size-4" /> Preferencias
          </h2>
          <div className="grid grid-cols-2 gap-3">
            <Campo etiqueta="Desde">
              <input type="time" step={900} className={claseInput} value={minAHora(prefs.hora_inicio)} onChange={(e) => setPrefs({ ...prefs, hora_inicio: horaAMin(e.target.value) })} />
            </Campo>
            <Campo etiqueta="Hasta">
              <input type="time" step={900} className={claseInput} value={minAHora(prefs.hora_fin)} onChange={(e) => setPrefs({ ...prefs, hora_fin: horaAMin(e.target.value) })} />
            </Campo>
          </div>
          <label className="flex items-start gap-3 rounded-xl bg-slate-50 p-3">
            <input type="checkbox" className="mt-0.5 size-4 accent-marca-700" checked={prefs.minimizar_huecos} onChange={(e) => setPrefs({ ...prefs, minimizar_huecos: e.target.checked })} />
            <span className="text-sm">
              <b className="font-medium">Minimizar horas muertas</b>
              <span className="block text-xs text-slate-500">Junta los bloques. Si lo desactivas, reparte la carga entre los días.</span>
            </span>
          </label>
          <ListaFranjas
            titulo="Franjas bloqueadas (comida, descansos)"
            ayuda="Ej. Comida 14:00–15:00 de lunes a viernes"
            franjas={prefs.bloqueos}
            onChange={(v) => setPrefs({ ...prefs, bloqueos: v })}
            multiDia
            conNombre
          />
          <Boton icono={Sparkles} className="w-full" onClick={generar} disabled={!actividades.length}>
            Generar horario
          </Boton>
        </Tarjeta>
      </div>

      {/* Resultado */}
      {resultado && (
        <Tarjeta>
          <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
            <div>
              <h2 className="font-semibold">{resultado.nombre || 'Horario generado'}</h2>
              <p className="text-sm text-slate-500">
                {duracionTexto(minutosSemana)} a la semana · {duracionTexto(resultado.horasMuertas)} de horas muertas
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Boton variante="secundario" icono={ImageIcon} onClick={() => exportar('png')} cargando={exportando === 'png'} className="px-3">
                Imagen
              </Boton>
              <Boton variante="secundario" icono={FileDown} onClick={() => exportar('pdf')} cargando={exportando === 'pdf'} className="px-3">
                PDF
              </Boton>
              {!resultado.nombre && (
                <Boton icono={Save} onClick={() => setGuardando(true)} className="px-3">
                  Guardar
                </Boton>
              )}
            </div>
          </div>

          {resultado.noColocadas.length > 0 && (
            <div className="mb-3">
              <Aviso tipo="alerta">
                No cupieron {resultado.noColocadas.length} sesiones: {[...new Set(resultado.noColocadas.map((n) => n.nombre))].join(', ')}. Amplía el rango de horas, los días permitidos o reduce la duración.
              </Aviso>
            </div>
          )}
          {resultado.conflictos.length > 0 && (
            <div className="mb-3">
              <Aviso tipo="error">
                Horarios fijos empalmados:{' '}
                {resultado.conflictos.map((c) => `${c.nombre} con ${c.con} (${DIAS[c.dia]} ${minAHora(c.inicio)})`).join('; ')}
              </Aviso>
            </div>
          )}

          {resultado.gruposElegidos?.length > 0 && (
            <div className="mb-4 rounded-xl bg-slate-50 p-3">
              <p className="mb-1.5 text-xs font-semibold tracking-wide text-slate-500 uppercase">Grupos elegidos</p>
              <ul className="grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2">
                {resultado.gruposElegidos.map((g) => (
                  <li key={g.nombre} className="flex justify-between gap-3">
                    <span className="truncate">{g.nombre}</span>
                    <span className="shrink-0 text-slate-500">{g.profesor}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <VistaHorario bloques={resultado.bloques} bloqueos={resultado.bloqueos} />

          {/* Copia fuera de pantalla con ancho fijo para exportar (también desde el celular) */}
          <div aria-hidden className="pointer-events-none fixed top-0 -left-[10000px]">
            <Cuadricula ref={exportRef} bloques={resultado.bloques} bloqueos={resultado.bloqueos} titulo={resultado.nombre || 'Mi horario · Cuadra'} className="w-[1100px] p-6" />
          </div>
        </Tarjeta>
      )}

      {editando && (
        <ActividadForm
          abierto
          inicial={editando}
          colorSugerido={colorSiguiente(actividades.map((a) => a.color))}
          alCerrar={() => setEditando(null)}
          alGuardar={guardarActividad}
        />
      )}

      <ImportarHorario abierto={importando} alCerrar={() => setImportando(false)} alConfirmar={confirmarImportacion} />

      <Modal abierto={guardando} alCerrar={() => setGuardando(false)} titulo="Guardar horario">
        <form onSubmit={guardarHorario} className="space-y-4">
          <Campo etiqueta="Nombre">
            <input className={claseInput} value={nombreHorario} onChange={(e) => setNombreHorario(e.target.value)} placeholder="Ej. Semestre otoño 2026" autoFocus maxLength={120} />
          </Campo>
          <div className="flex justify-end gap-2">
            <Boton type="button" variante="secundario" onClick={() => setGuardando(false)}>Cancelar</Boton>
            <Boton type="submit" icono={Save}>Guardar</Boton>
          </div>
        </form>
      </Modal>

      <Modal abierto={verGuardados} alCerrar={() => setVerGuardados(false)} titulo="Horarios guardados">
        {!guardados.length ? (
          <p className="py-6 text-center text-sm text-slate-500">Todavía no guardas ningún horario.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {guardados.map((h) => (
              <li key={h.id} className="flex items-center gap-3 py-3">
                <button onClick={() => abrirGuardado(h)} className="min-w-0 flex-1 text-left">
                  <p className="truncate font-medium">{h.nombre}</p>
                  <p className="text-xs text-slate-500">
                    {new Date(h.created_at).toLocaleDateString('es-MX', { dateStyle: 'medium' })} · {h.bloques.length} bloques
                  </p>
                </button>
                <button onClick={() => borrarGuardado(h.id)} className="rounded-lg p-2 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Eliminar">
                  <Trash2 className="size-4" />
                </button>
              </li>
            ))}
          </ul>
        )}
      </Modal>
    </div>
  )
}
