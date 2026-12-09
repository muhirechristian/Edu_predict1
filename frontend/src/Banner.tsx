import { useEffect, useState } from 'react'
import { api } from './api'

/** Says whether what is on screen comes from made-up data. */
export default function Banner({ page }: { page: string }) {
  const [synthetic, setSynthetic] = useState<boolean>()
  useEffect(() => {
    Promise.all([api.datasets(), api.models()]).then(([datasets, models]) => {
      const used = [datasets.find((d) => d.is_active)?.id, models.find((m) => m.is_active)?.dataset_id]
      setSynthetic(used.every((id) => !id || datasets.find((d) => d.id === id)?.synthetic))
    }, () => setSynthetic(false))  // when unsure, show the cautious wording
  }, [page])

  if (synthetic === undefined) return null // nothing until we know, so the wrong wording never flashes
  return (
    <p className="mb-4 rounded-lg border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      {synthetic
        ? <>All data in use is <strong>synthetic</strong>. Results are not evidence about real students and must not be used to make decisions about anyone.</>
        : <>This app is <strong>not validated</strong>. Do not use its results to make decisions about anyone.</>}
    </p>
  )
}
