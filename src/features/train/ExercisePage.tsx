import { useNavigate, useParams } from 'react-router-dom'
import { ChevronLeft } from 'lucide-react'
import { getExercise } from '../../db/exercises'
import { BarHeader, Empty, IconButton, Page } from '../../components/ui'
import ExerciseInfo from '../../components/ExerciseInfo'

export default function ExercisePage() {
  const { id } = useParams()
  const nav = useNavigate()
  const e = id ? getExercise(id) : undefined
  return (
    <Page>
      <BarHeader
        left={
          <IconButton aria-label="Back" onClick={() => nav(-1)}>
            <ChevronLeft size={22} />
          </IconButton>
        }
      />
      {e ? (
        <>
          <h1 style={{ fontSize: 30, fontWeight: 650, letterSpacing: '-0.03em', lineHeight: 1.1, margin: '-8px 0 18px' }}>{e.name}</h1>
          <ExerciseInfo exercise={e} />
        </>
      ) : (
        <Empty title="Exercise not found" />
      )}
    </Page>
  )
}
