export const MUSCLES = ['chest', 'back', 'shoulders', 'biceps', 'triceps', 'quads', 'hamstrings', 'glutes', 'calves', 'abs']
// the exercise data uses finer names
const GROUP: Record<string, string> = { lats: 'back', 'middle back': 'back', 'lower back': 'back', traps: 'back', quadriceps: 'quads', abdominals: 'abs', adductors: 'quads', abductors: 'glutes', forearms: 'biceps' }
export const group = (m: string) => GROUP[m] ?? m
