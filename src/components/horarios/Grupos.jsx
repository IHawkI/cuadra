import { Users, X } from 'lucide-react'
import { sesionTexto } from '../../lib/utils.js'

/**
 * Lista de grupos/profesores de una materia. Con `onQuitar` cada grupo se puede descartar
 * (p. ej. si no quieres a ese profesor y el generador no debe elegirlo).
 */
export default function Grupos({ grupos, onQuitar }) {
  if (!grupos?.length) return null
  return (
    <ul className="mt-1 space-y-1">
      {grupos.map((g, i) => (
        <li key={i} className="flex items-start gap-1.5 text-xs text-slate-500">
          <Users className="mt-0.5 size-3 shrink-0" />
          <span className="min-w-0 flex-1">
            <span className="font-medium text-slate-600">{g.profesor || 'Grupo'}</span>
            {' · '}
            {g.sesiones.map(sesionTexto).join(', ')}
          </span>
          {onQuitar && grupos.length > 1 && (
            <button type="button" onClick={() => onQuitar(i)} className="rounded p-0.5 text-slate-400 hover:bg-red-50 hover:text-red-600" aria-label={`Quitar ${g.profesor}`} title="No usar este grupo">
              <X className="size-3.5" />
            </button>
          )}
        </li>
      ))}
    </ul>
  )
}
