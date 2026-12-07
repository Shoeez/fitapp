import { useNavigate, useSearchParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { BarHeader, IconButton, Page } from '../../components/ui'
import { ExerciseFilters, ExerciseRows, useExerciseFilter } from '../../components/ExerciseList'
import { CATEGORIES } from '../../db/exercises'
import type { Category } from '../../db/types'

export default function LibraryPage() {
  const nav = useNavigate()
  const [params] = useSearchParams()
  const c = params.get('c')
  const initial = CATEGORIES.some((x) => x.id === c) ? (c as Category) : 'all'
  const f = useExerciseFilter(initial)
  return (
    <Page>
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={22} />
          </IconButton>
        }
        title="Exercises"
      />
      <ExerciseFilters {...f} />
      <ExerciseRows list={f.list} onPick={(e) => nav(`/train/exercise/${e.id}`)} />
    </Page>
  )
}
