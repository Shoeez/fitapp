import { useEffect, useState } from 'react'
import { Button, Sheet } from './ui'
import { ExerciseFilters, ExerciseRows, useExerciseFilter } from './ExerciseList'

export default function ExercisePicker({
  open,
  onClose,
  onDone,
}: {
  open: boolean
  onClose: () => void
  onDone: (ids: string[]) => void
}) {
  const f = useExerciseFilter()
  const [picked, setPicked] = useState<string[]>([])
  useEffect(() => {
    if (open) setPicked([])
  }, [open])
  const toggle = (id: string) => setPicked((p) => (p.includes(id) ? p.filter((x) => x !== id) : [...p, id]))
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add exercises"
      action={
        <Button
          small
          variant={picked.length ? 'accent' : 'secondary'}
          onClick={() => {
            onDone(picked)
            onClose()
          }}
          disabled={!picked.length}
        >
          Add{picked.length ? ` ${picked.length}` : ''}
        </Button>
      }
    >
      <ExerciseFilters {...f} />
      <ExerciseRows list={f.list} onPick={(e) => toggle(e.id)} selected={new Set(picked)} />
    </Sheet>
  )
}
