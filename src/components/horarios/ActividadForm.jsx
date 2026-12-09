import { useState } from 'react'
import { Plus, Trash2 } from 'lucide-react'
import { Boton, Campo, Modal, SelectorDias, claseInput } from '../ui.jsx'
import { COLORES, DIAS, horaAMin, minAHora, cx } from '../../lib/utils.js'
import Grupos from './Grupos.jsx'

const VACIA = {
  nombre: '',
  color: COLORES[0],
  duracion_min: 60,
  sesiones: 1,
  dias_permitidos: [0, 1, 2, 3, 4],
  franjas_bloqueadas: [],
  horarios_fijos: [],
  grupos: [],
}

/** Alta/edición de una actividad, materia o turno. */
export default function ActividadForm({ abierto, inicial, colorSugerido, alCerrar, alGuardar }) {
  const [a, setA] = useState(() => ({ ...VACIA, color: colorSugerido ?? VACIA.color, ...inicial, grupos: inicial?.grupos ?? [] }))
  const [guardando, setGuardando] = useState(false)
  const set = (campo, valor) => setA((prev) => ({ ...prev, [campo]: valor }))

  const horas = Math.floor(a.duracion_min / 60)
  const minutos = a.duracion_min % 60

  async function enviar(e) {
    e.preventDefault()
    if (!a.nombre.trim()) return
    setGuardando(true)
    await alGuardar({ ...a, nombre: a.nombre.trim() })
    setGuardando(false)
  }

  return (
    <Modal abierto={abierto} alCerrar={alCerrar} titulo={inicial?.id ? 'Editar actividad' : 'Nueva actividad'}>
      <form onSubmit={enviar} className="space-y-4">
        <Campo etiqueta="Nombre (materia, turno o actividad)">
          <input className={claseInput} value={a.nombre} onChange={(e) => set('nombre', e.target.value)} placeholder="Ej. Cálculo integral" autoFocus required maxLength={120} />
        </Campo>

        <Campo etiqueta="Color">
          <div className="flex flex-wrap gap-2">
            {COLORES.map((c) => (
              <button
                type="button"
                key={c}
                onClick={() => set('color', c)}
                className={cx('size-8 rounded-full ring-offset-2 transition', a.color === c && 'ring-2 ring-slate-800')}
                style={{ background: c }}
                aria-label={`Color ${c}`}
              />
            ))}
          </div>
        </Campo>

        <div className="grid grid-cols-3 gap-3">
          <Campo etiqueta="Horas">
            <input type="number" min={0} max={16} className={claseInput} value={horas} onChange={(e) => set('duracion_min', Math.max(5, Number(e.target.value) * 60 + minutos))} />
          </Campo>
          <Campo etiqueta="Minutos">
            <select className={claseInput} value={minutos} onChange={(e) => set('duracion_min', Math.max(5, horas * 60 + Number(e.target.value)))}>
              {[0, 15, 30, 45].map((m) => <option key={m} value={m}>{m}</option>)}
            </select>
          </Campo>
          <Campo etiqueta="Veces/semana">
            <input type="number" min={1} max={21} className={claseInput} value={a.sesiones} onChange={(e) => set('sesiones', Math.min(21, Math.max(1, Number(e.target.value))))} disabled={a.horarios_fijos.length > 0 || a.grupos.length > 0} />
          </Campo>
        </div>

        {a.grupos.length > 0 && (
          <div className="rounded-xl bg-slate-50 p-3">
            <p className="text-xs font-medium text-slate-600">Grupos / profesores ({a.grupos.length})</p>
            <p className="text-xs text-slate-400">El generador elige uno. Quita los que no quieras tomar.</p>
            <Grupos grupos={a.grupos} onQuitar={(g) => set('grupos', a.grupos.filter((_, k) => k !== g))} />
          </div>
        )}

        <Campo etiqueta="Días permitidos">
          <SelectorDias valor={a.dias_permitidos} onChange={(v) => set('dias_permitidos', v)} />
        </Campo>

        <ListaFranjas
          titulo="Franjas en las que NO puede ir"
          ayuda="Ej. no antes de las 9:00 los lunes"
          franjas={a.franjas_bloqueadas}
          onChange={(v) => set('franjas_bloqueadas', v)}
          multiDia
        />

        <ListaFranjas
          titulo="Horario fijo (opcional)"
          ayuda="Si lo defines, el generador no la mueve."
          franjas={a.horarios_fijos}
          onChange={(v) => set('horarios_fijos', v)}
        />

        <div className="flex justify-end gap-2 pt-2">
          <Boton type="button" variante="secundario" onClick={alCerrar}>Cancelar</Boton>
          <Boton type="submit" cargando={guardando}>Guardar</Boton>
        </div>
      </form>
    </Modal>
  )
}

/** Lista editable de franjas {dia|dias, inicio, fin}. */
export function ListaFranjas({ titulo, ayuda, franjas, onChange, multiDia = false, conNombre = false }) {
  const nueva = multiDia ? { dias: [0, 1, 2, 3, 4], inicio: 840, fin: 900, ...(conNombre && { nombre: 'Comida' }) } : { dia: 0, inicio: 480, fin: 540 }
  const actualizar = (i, cambios) => onChange(franjas.map((f, k) => (k === i ? { ...f, ...cambios } : f)))

  return (
    <div>
      <div className="mb-1.5 flex items-center justify-between">
        <span className="text-xs font-medium text-slate-600">{titulo}</span>
        <button type="button" onClick={() => onChange([...franjas, nueva])} className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-marca-700 hover:bg-marca-50">
          <Plus className="size-3.5" /> Agregar
        </button>
      </div>
      {!franjas.length && <p className="text-xs text-slate-400">{ayuda}</p>}
      <div className="space-y-2">
        {franjas.map((f, i) => (
          <div key={i} className="space-y-2 rounded-xl bg-slate-50 p-2.5">
            <div className="flex flex-wrap items-center gap-2">
              {conNombre && (
                <input className={cx(claseInput, 'min-w-0 flex-1 py-1.5')} value={f.nombre ?? ''} onChange={(e) => actualizar(i, { nombre: e.target.value })} placeholder="Nombre" />
              )}
              {!multiDia && (
                <select className={cx(claseInput, 'w-auto py-1.5')} value={f.dia} onChange={(e) => actualizar(i, { dia: Number(e.target.value) })}>
                  {DIAS.map((d, k) => <option key={d} value={k}>{d}</option>)}
                </select>
              )}
              <input type="time" step={900} className={cx(claseInput, 'w-auto py-1.5')} value={minAHora(f.inicio)} onChange={(e) => actualizar(i, { inicio: horaAMin(e.target.value) })} />
              <span className="text-slate-400">–</span>
              <input type="time" step={900} className={cx(claseInput, 'w-auto py-1.5')} value={minAHora(f.fin)} onChange={(e) => actualizar(i, { fin: horaAMin(e.target.value) })} />
              <button type="button" onClick={() => onChange(franjas.filter((_, k) => k !== i))} className="ml-auto rounded-lg p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label="Quitar">
                <Trash2 className="size-4" />
              </button>
            </div>
            {multiDia && <SelectorDias valor={f.dias} onChange={(v) => actualizar(i, { dias: v })} />}
          </div>
        ))}
      </div>
    </div>
  )
}
