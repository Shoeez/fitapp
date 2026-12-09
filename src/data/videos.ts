// hand picked YouTube demos, a few per move in case one is removed or blocks embedding
export const VIDEOS: Record<string, string[]> = {
  'goblet-squat': ['8WUe1MNvN8Y', 'X5FHhI0ZQdE', '6mf0oa2GGUc'],
  plank: ['FVQPBKw7FwI', 'vZ0Ois9Fli4', 'oPgZR4jlZi4'],
  'dead-bug': ['bxn9FBrt4-A', 'kSYl6XOzQ5U', '3eqodmkpkfA'],
  'butt-lift-bridge': ['R1OXPHRqehw', '3nQeWv5Tx1A', 'MD_-0I7LIiQ'],
  'air-bike': ['VaL7XWK3MVE', 'kDPxFoCmb-w', 'W0iiU4xTNu0'],
  pushups: ['WDIpL0pjun0', 'mECzqUIDWfU', 'zF0jbubK_jU'],
  'one-arm-dumbbell-row': ['pYcpY20QaE8', 'ZRSGpBUVcNw', 'S_kOe9mOLlg'],
  'dumbbell-bench-press': ['Y_7aHqXeCfQ', '5Y3VZsLb1Ys', 'bVCsBdAv8SQ'],
  'bodyweight-squat': ['m0GcZ24pK6k', 'DlS-GAF8Edg', 'ZLJBfYF_oO0'],
  'stiff-legged-dumbbell-deadlift': ['hQgFixeXdZo', 'IJdUtnxAmNo', 'wqMYwk_-P14'],
  'side-lateral-raise': ['XPPfnSEATJA', 'OK1k6NdNo1I', 'nnH63icHYXY'],
  'dumbbell-shoulder-press': ['qEwKCR5JCog', 's8RaTGasEY0', 'k6tzKisR3NY'],
  'dumbbell-bicep-curl': ['0OA-DqdTyZA', '93R8V6uvwHc', '2fgl84BLDHc'],
}

export const ytSearch = (name: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(name + ' proper form')}`
